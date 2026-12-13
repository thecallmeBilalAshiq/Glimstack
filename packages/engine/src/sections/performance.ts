// Section J: what the page cost to load, measured by the page collector, plus Core Web Vitals from
// Google PageSpeed Insights when the scanner has a key (PLAN §8 row J).

export type PageTimings = {
  /** Navigation start → load event, ms. */
  loadMs: number | null;
  /** Bytes over the network (transfer sizes; 0 for cached or cross-origin without Timing-Allow-Origin). */
  bytes: number;
  requests: number;
  /** Requests to hosts outside the page's own site. */
  thirdPartyRequests: number;
  /** Redirect hops before the page itself loaded. */
  redirects?: number;
};

/** Vital name → value: ms for all but `cls` (unitless). */
export type VitalName = 'lcp' | 'cls' | 'inp' | 'fcp' | 'ttfb' | 'tbt';
export type VitalValues = Partial<Record<VitalName, number>>;
/** PageSpeed Insights: real-user data (Chrome UX Report, p75 over 28 days) when Google has it, and a lab run. */
export type Vitals = { score: number | null; field: VitalValues | null; lab: VitalValues };

export type Rating = 'good' | 'needs improvement' | 'poor';
export type RatedVitals = Partial<Record<VitalName, { value: number; rating: Rating }>>;
export type Performance = PageTimings & {
  thirdPartyShare: number;
  vitals: { score: number | null; field: RatedVitals | null; lab: RatedVitals } | null;
};

/** Google's published "good" and "poor" thresholds (web.dev/articles/vitals; TBT from Lighthouse). */
const BANDS: Record<VitalName, [number, number]> = {
  lcp: [2500, 4000],
  cls: [0.1, 0.25],
  inp: [200, 500],
  fcp: [1800, 3000],
  ttfb: [800, 1800],
  tbt: [200, 600],
};

export const rate = (name: VitalName, value: number): Rating =>
  value <= BANDS[name][0] ? 'good' : value <= BANDS[name][1] ? 'needs improvement' : 'poor';

const rateAll = (v: VitalValues): RatedVitals =>
  Object.fromEntries(
    (Object.entries(v) as [VitalName, number][]).map(([k, value]) => [
      k,
      { value, rating: rate(k, value) },
    ]),
  );

export function buildPerformance(t: PageTimings, vitals: Vitals | null = null): Performance {
  return {
    ...t,
    thirdPartyShare: t.requests ? Math.round((t.thirdPartyRequests / t.requests) * 100) / 100 : 0,
    vitals: vitals && {
      score: vitals.score,
      field: vitals.field && rateAll(vitals.field),
      lab: rateAll(vitals.lab),
    },
  };
}
