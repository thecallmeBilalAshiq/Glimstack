// The worker loop: `concurrency` slots, each claiming and running one scan at a time (PLAN §9).
import { setTimeout as sleep } from 'node:timers/promises';
import {
  type Detection,
  ENGINE_VERSION,
  FINGERPRINTS_VERSION,
  gradeReport,
  REPORT_VERSION,
  type Report,
  type Section,
  type Signals,
  scoreVibe,
} from '@glimstack/engine';
import {
  buildCdn,
  buildPerformance,
  buildPrivacy,
  buildSecurityHeaders,
  buildSeo,
} from '@glimstack/engine/sections';
import type postgres from 'postgres';
import { detectInWorker } from './detect.ts';
import { extraSections } from './extras.ts';
import { type Claimed, claim } from './queue.ts';
import { type Collector, type Facts, runCollectors, type Sections } from './runner.ts';
import { saveScan } from './save.ts';
import { type SecurityCheck, securityCheck } from './security.ts';

export type WorkerOptions = {
  concurrency: number;
  collectors: readonly Collector[];
  /** Idle backoff: starts at `idleMs`, doubles while the queue stays empty, up to `maxIdleMs`. */
  idleMs?: number;
  maxIdleMs?: number;
};

/**
 * Sections built from the page once detection is done (D-038). A blocked or failed page passes its
 * status on, so the report says why each one is missing.
 */
export function pageSections(
  a: Section | undefined,
  signals: Partial<Signals>,
  facts: Partial<Facts>,
): Sections {
  if (!a) return {};
  if (a.status !== 'ok')
    return Object.fromEntries((['C', 'H', 'I', 'J', 'K', 'Q'] as const).map((id) => [id, a]));
  const detections = a.data as Detection[];
  const ok = <T>(data: T): Section => ({ status: 'ok', data });
  const out: Sections = {
    C: ok(buildCdn(detections, signals.dns?.cname ?? [])),
    H: ok(buildSecurityHeaders(signals.headers ?? {})),
    I: ok(
      buildSeo({
        html: signals.html ?? '',
        meta: signals.meta ?? {},
        robots: signals.robots ?? '',
        sitemap: facts.sitemap ?? null,
      }),
    ),
    K: ok(buildPrivacy(detections, Object.keys(signals.cookies ?? {}))),
    Q: ok(scoreVibe(signals as Signals, detections)), // same signals the popup scores (GS-28)
  };
  out.J = facts.timings
    ? ok(buildPerformance(facts.timings, facts.vitals))
    : { status: 'unavailable', reason: 'no page timings' };
  return out;
}

/** Runs the collectors, then detection, then stores the report and the stack history. */
export async function runScan(
  sql: postgres.Sql,
  job: Claimed,
  collectors: readonly Collector[],
  security: SecurityCheck = securityCheck(),
) {
  const url = `https://${job.hostname}/`;
  const startedAt = new Date().toISOString();
  try {
    const { sections, signals, facts } = await runCollectors(url, collectors);
    // Detection waits for every collector: DNS records and the certificate issuer match fingerprints too.
    if (!sections.A && signals.url) {
      try {
        sections.A = { status: 'ok', data: await detectInWorker(signals as Signals) };
      } catch (error) {
        sections.A = { status: 'unavailable', reason: (error as Error).message };
      }
    }
    Object.assign(sections, pageSections(sections.A, signals, facts));
    Object.assign(sections, await extraSections(url, sections, signals, facts));
    // R reads A, E, G and H, so it runs last (PLAN §25). No page collector, no R (like C, H–K).
    if (sections.A)
      sections.R = await security(url, signals, sections).catch((error: Error) => ({
        status: 'unavailable' as const,
        reason: error.message,
      }));
    const report: Report = {
      reportVersion: REPORT_VERSION,
      url,
      engineVersion: ENGINE_VERSION,
      fingerprintsVersion: FINGERPRINTS_VERSION,
      startedAt,
      sections,
      finishedAt: new Date().toISOString(),
    };
    report.grade = gradeReport(report); // stored, so the grade stays what it was at scan time
    await saveScan(sql, job, report);
  } catch (error) {
    // runCollectors never throws, so this is a database or bug-level failure: record it, keep going.
    await sql`update scans set status = 'failed', error = ${String(error)}, finished_at = now()
               where id = ${job.id} and status = 'running' and attempts = ${job.attempts}`.catch(
      () => {},
    );
  }
}

/** Starts the slots. `stop()` stops claiming new scans and resolves once running ones finish. */
export function startWorker(sql: postgres.Sql, opts: WorkerOptions): { stop: () => Promise<void> } {
  const { concurrency, collectors, idleMs = 500, maxIdleMs = 5_000 } = opts;
  const stopping = new AbortController();
  const slot = async () => {
    let wait = idleMs;
    while (!stopping.signal.aborted) {
      let job: Claimed | null = null;
      try {
        job = await claim(sql);
      } catch (error) {
        console.error('claim failed', error); // database blip: back off like an empty queue
      }
      if (!job) {
        await sleep(wait, undefined, { signal: stopping.signal }).catch(() => {});
        wait = Math.min(wait * 2, maxIdleMs);
        continue;
      }
      wait = idleMs;
      await runScan(sql, job, collectors);
    }
  };
  const slots = Array.from({ length: concurrency }, slot);
  return {
    stop: async () => {
      stopping.abort();
      await Promise.all(slots);
    },
  };
}
