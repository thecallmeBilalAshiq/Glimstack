// Runs every collector in parallel. Each gets its own time limit, the whole scan gets 45 s, and a
// collector that throws, hangs or overruns marks its sections `unavailable`: one bad collector never
// costs the rest of the report (PLAN §9 step 4).
import type { Section, SectionId, Signals } from '@glimstack/engine';
import type { PageTimings, Sitemap, Vitals } from '@glimstack/engine/sections';
import type { A11y } from './page/axe.ts';

export type Sections = Partial<Record<SectionId, Section>>;

/** Page measurements the post-detection section builders need (J, I). */
/** `a11y`: axe-core violations; undefined when the check didn't run. */
export type Facts = { timings: PageTimings; sitemap: Sitemap | null; vitals: Vitals; a11y: A11y[] };

/** What a collector found: report sections, facts for the engine (e.g. DNS records), page facts. */
export type Collected = { sections: Sections; signals?: Partial<Signals>; facts?: Partial<Facts> };

export type Collector = {
  /** The sections it fills, so a failure can mark each one unavailable. */
  sections: readonly SectionId[];
  timeoutMs: number;
  /** `signal` aborts when this collector's time is up; collectors pass it to sockets and browsers. */
  run: (url: string, signal: AbortSignal) => Promise<Collected>;
};

export const SCAN_BUDGET_MS = 45_000;

const failed = (ids: readonly SectionId[], reason: string): Sections =>
  Object.fromEntries(ids.map((id) => [id, { status: 'unavailable', reason }]));

export async function runCollectors(
  url: string,
  collectors: readonly Collector[],
  budgetMs = SCAN_BUDGET_MS,
): Promise<Required<Collected>> {
  const results = await Promise.all(
    collectors.map(async (c): Promise<Collected> => {
      const ms = Math.min(c.timeoutMs, budgetMs);
      const ctrl = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<Collected>((resolve) => {
        timer = setTimeout(() => {
          ctrl.abort();
          resolve({ sections: failed(c.sections, `timed out after ${ms} ms`) });
        }, ms);
      });
      try {
        return await Promise.race([c.run(url, ctrl.signal), timeout]);
      } catch (error) {
        return { sections: failed(c.sections, (error as Error).message || 'failed') };
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const sections: Sections = {};
  const signals: Partial<Signals> = {};
  const facts: Partial<Facts> = {};
  for (const r of results) {
    Object.assign(sections, r.sections);
    Object.assign(signals, r.signals);
    Object.assign(facts, r.facts);
  }
  return { sections, signals, facts };
}
