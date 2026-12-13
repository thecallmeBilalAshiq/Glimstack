// Core Web Vitals for section J from Google PageSpeed Insights (PLAN §8 row J). Runs only when
// PAGESPEED_API_KEY is set. Google loads the page from its own servers, so this costs the site one
// more visit but sends nothing about our visitors.
import type { Vitals } from '@glimstack/engine/sections';
import { safeFetch } from '@glimstack/url-safety';
import type { Collector } from '../runner.ts';
import type { Fetch } from './rdap.ts';

const API = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
/** Only the numbers we show: keeps the answer a few KB instead of ~1 MB. */
const FIELDS =
  'loadingExperience/metrics,lighthouseResult/categories/performance/score,' +
  [
    'largest-contentful-paint',
    'cumulative-layout-shift',
    'total-blocking-time',
    'first-contentful-paint',
    'server-response-time',
  ]
    .map((a) => `lighthouseResult/audits/${a}/numericValue`)
    .join(',');
/** PSI's default quota per key (Google Cloud console → Quotas). */
export const DAILY_LIMIT = 25_000;

const psiFetch: Fetch = async (url) => {
  // Lighthouse runs a full mobile page load on Google's side: 10–40 s is normal.
  const r = await safeFetch(url, { maxBytes: 1024 * 1024, timeoutMs: 40_000 });
  let json: unknown = null;
  try {
    json = JSON.parse(new TextDecoder().decode(r.body));
  } catch {}
  return { status: r.status, json };
};

type Psi = {
  loadingExperience?: { metrics?: Record<string, { percentile?: number }> };
  lighthouseResult?: {
    categories?: { performance?: { score?: number | null } };
    audits?: Record<string, { numericValue?: number }>;
  };
};

/** PSI JSON → Vitals. Field CLS comes as an integer ×100 (5 = 0.05). */
export function parsePageSpeed(json: unknown): Vitals {
  const psi = (json ?? {}) as Psi;
  const m = psi.loadingExperience?.metrics ?? {};
  const p = (k: string) => m[k]?.percentile;
  const field = Object.fromEntries(
    (
      [
        ['lcp', p('LARGEST_CONTENTFUL_PAINT_MS')],
        [
          'cls',
          p('CUMULATIVE_LAYOUT_SHIFT_SCORE') === undefined
            ? undefined
            : (p('CUMULATIVE_LAYOUT_SHIFT_SCORE') as number) / 100,
        ],
        ['inp', p('INTERACTION_TO_NEXT_PAINT')],
        ['fcp', p('FIRST_CONTENTFUL_PAINT_MS')],
        ['ttfb', p('EXPERIMENTAL_TIME_TO_FIRST_BYTE')],
      ] as const
    ).filter(([, v]) => typeof v === 'number'),
  );
  const a = psi.lighthouseResult?.audits ?? {};
  const n = (k: string) => a[k]?.numericValue;
  const lab = Object.fromEntries(
    (
      [
        ['lcp', n('largest-contentful-paint')],
        ['cls', n('cumulative-layout-shift')],
        ['tbt', n('total-blocking-time')],
        ['fcp', n('first-contentful-paint')],
        ['ttfb', n('server-response-time')],
      ] as const
    )
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => [
        k,
        k === 'cls' ? Math.round((v as number) * 1000) / 1000 : Math.round(v as number),
      ]),
  );
  const score = psi.lighthouseResult?.categories?.performance?.score;
  return {
    score: typeof score === 'number' ? Math.round(score * 100) : null,
    field: Object.keys(field).length ? field : null,
    lab,
  };
}

/**
 * Fills `facts.vitals`; fills no section itself, so a failure only leaves J without vitals.
 * shortcut: the daily count lives in this process; with several workers on one key, move it to the
 * database (or give each worker its own key) before traffic nears the quota.
 */
export function pageSpeedCollector(key: string, fetchJson: Fetch = psiFetch): Collector {
  let day = '';
  let used = 0;
  return {
    sections: [],
    timeoutMs: 42_000,
    run: async (url) => {
      const today = new Date().toISOString().slice(0, 10);
      if (today !== day) [day, used] = [today, 0];
      if (used >= DAILY_LIMIT) throw new Error('PageSpeed Insights daily quota used up');
      used++;
      const q = new URLSearchParams({
        url,
        strategy: 'mobile',
        category: 'performance',
        fields: FIELDS,
      });
      if (key) q.set('key', key);
      const r = await fetchJson(`${API}?${q}`);
      if (r.status === 429) used = DAILY_LIMIT; // Google says the quota is gone: stop asking until tomorrow
      if (r.status !== 200) throw new Error(`PageSpeed Insights answered ${r.status}`);
      return { sections: {}, facts: { vitals: parsePageSpeed(r.json) } };
    },
  };
}
