// Section J: what the page cost to load, measured by the page collector (PLAN §8 row J).

export type PageTimings = {
  /** Navigation start → load event, ms. */
  loadMs: number | null;
  /** Bytes over the network (transfer sizes; 0 for cached or cross-origin without Timing-Allow-Origin). */
  bytes: number;
  requests: number;
  /** Requests to hosts outside the page's own site. */
  thirdPartyRequests: number;
};
export type Performance = PageTimings & { thirdPartyShare: number };

export function buildPerformance(t: PageTimings): Performance {
  return {
    ...t,
    thirdPartyShare: t.requests ? Math.round((t.thirdPartyRequests / t.requests) * 100) / 100 : 0,
  };
}
