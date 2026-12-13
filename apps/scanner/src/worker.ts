// The worker loop: `concurrency` slots, each claiming and running one scan at a time (PLAN §9).
import { setTimeout as sleep } from 'node:timers/promises';
import {
  ENGINE_VERSION,
  FINGERPRINTS_VERSION,
  REPORT_VERSION,
  type Report,
  type Signals,
} from '@glimstack/engine';
import type postgres from 'postgres';
import { detectInWorker } from './detect.ts';
import { type Claimed, claim } from './queue.ts';
import { type Collector, runCollectors } from './runner.ts';

export type WorkerOptions = {
  concurrency: number;
  collectors: readonly Collector[];
  /** Idle backoff: starts at `idleMs`, doubles while the queue stays empty, up to `maxIdleMs`. */
  idleMs?: number;
  maxIdleMs?: number;
};

/** Builds the report and stores it. GS-19 adds the stack history (`domain_technologies`). */
export async function runScan(sql: postgres.Sql, job: Claimed, collectors: readonly Collector[]) {
  const url = `https://${job.hostname}/`;
  const startedAt = new Date().toISOString();
  try {
    const { sections, signals } = await runCollectors(url, collectors);
    // Detection waits for every collector: DNS records and the certificate issuer match fingerprints too.
    if (!sections.A && signals.url) {
      try {
        sections.A = { status: 'ok', data: await detectInWorker(signals as Signals) };
      } catch (error) {
        sections.A = { status: 'unavailable', reason: (error as Error).message };
      }
    }
    const report: Report = {
      reportVersion: REPORT_VERSION,
      url,
      engineVersion: ENGINE_VERSION,
      fingerprintsVersion: FINGERPRINTS_VERSION,
      startedAt,
      sections,
      finishedAt: new Date().toISOString(),
    };
    await sql`
      update scans set status = 'done', report = ${sql.json(report as unknown as postgres.JSONValue)}, engine_version = ${ENGINE_VERSION},
             fingerprints_version = ${FINGERPRINTS_VERSION}, finished_at = now(), error = null
       where id = ${job.id} and status = 'running'`;
  } catch (error) {
    // runCollectors never throws, so this is a database or bug-level failure: record it, keep going.
    await sql`update scans set status = 'failed', error = ${String(error)}, finished_at = now()
               where id = ${job.id} and status = 'running'`.catch(() => {});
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
