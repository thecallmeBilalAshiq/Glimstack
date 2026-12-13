// Section K: trackers and consent (PLAN §8 row K). We never click a consent banner, so every cookie
// present after load was set before consent.
import type { Detection } from '../types.ts';

const TRACKER_CATEGORIES = new Set(['Analytics', 'Advertising', 'Tag managers', 'Retargeting']);
/** Cookie names of common trackers, for the "set before consent" list. */
const TRACKING_COOKIE =
  /^(_ga|_gid|_gat|_gcl_|_fbp|_fbc|_uet|_tt_|_ttp|_pin_|_hj|_clck|_clsk|ajs_|mp_|amplitude|_rdt|li_|bcookie|IDE$|test_cookie$|MUID$)/i;

export type Privacy = {
  trackers: { slug: string; name: string; categories: string[] }[];
  consentManager: string[];
  cookiesBeforeConsent: string[];
  trackingCookiesBeforeConsent: string[];
};

export function buildPrivacy(
  detections: readonly Detection[],
  cookieNames: readonly string[],
): Privacy {
  const names = [...cookieNames].sort();
  return {
    trackers: detections
      .filter((d) => d.categories.some((c) => TRACKER_CATEGORIES.has(c)))
      .map((d) => ({ slug: d.slug, name: d.name, categories: d.categories })),
    consentManager: detections
      .filter((d) => d.categories.includes('Cookie compliance'))
      .map((d) => d.name),
    cookiesBeforeConsent: names,
    trackingCookiesBeforeConsent: names.filter((n) => TRACKING_COOKIE.test(n)),
  };
}
