// Popup side of a scan (PLAN §7): run both collectors in the tab, detect, cache per tab + URL.
import {
  CAPS,
  type Detection,
  detect,
  getProbes,
  scoreVibe,
  type VibeScore,
} from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { browser } from 'wxt/browser';
import { documentUrl, headersKey, type StoredHeaders } from './auto.ts';
import {
  buildSignals,
  collectIsolated,
  collectMain,
  type Limits,
  propertyProbes,
} from './collect.ts';

export type ScanResult = {
  url: string;
  detections: Detection[];
  /** False when the header fetch failed, so header-based detections are missing. */
  headersOk: boolean;
  /** Vibe score (GS-28). Missing on results cached by an older version. */
  vibe?: VibeScore;
};

const LIMITS: Limits = {
  html: CAPS.html,
  text: CAPS.text,
  css: CAPS.css,
  script: CAPS.script,
  scriptCount: CAPS.scriptCount,
  listCount: CAPS.listCount,
  elements: 10,
  value: 500,
};

/** Pages Chrome never lets extensions script: non-web schemes and the Web Store. */
export function isRestricted(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
  return (
    u.hostname === 'chromewebstore.google.com' ||
    (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore'))
  );
}

/** One cache entry per tab (its latest URL), so auto-detect's scan of every page load stays bounded. */
export const cacheKey = (tabId: number): string => `scan:${tabId}`;
type Cached = { url: string; result: ScanResult };

// shortcut: in on-click mode no worker runs, so a closed tab's entry stays until the browser
// restarts (one per tab, 10 MB quota); add a tabs.onRemoved cleanup if that ever matters.
export async function scanTab(tabId: number, url: string): Promise<ScanResult> {
  const key = cacheKey(tabId);
  const cached = (await browser.storage.session.get(key))[key] as Cached | undefined;
  if (cached?.url === url) return cached.result;

  // Auto-detect mode: the real headers of this document, when the service worker saw them.
  // A bfcache or in-page navigation has no new response, so a URL mismatch falls back to the fetch.
  const hk = headersKey(tabId);
  const stored = (await browser.storage.session.get(hk))[hk] as StoredHeaders | undefined;
  const realHeaders = stored?.url === documentUrl(url) ? stored.headers : undefined;

  const db = defaultDb();
  const probes = getProbes(db);
  const [[iso], [main]] = await Promise.all([
    browser.scripting.executeScript({
      target: { tabId },
      world: 'ISOLATED',
      func: collectIsolated,
      args: [{ domSelectors: probes.domSelectors, dom: probes.dom }, LIMITS, !realHeaders],
    }),
    browser.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: collectMain,
      args: [probes.jsPaths, propertyProbes(probes), LIMITS],
    }),
  ]);
  if (!iso?.result) throw new Error('The page returned nothing.');
  const headers = realHeaders ?? iso.result.headers;
  const signals = buildSignals({ ...iso.result, headers }, main?.result);
  // chrome.cookies exists only while auto-detect's optional permission is granted. It adds the
  // HttpOnly cookies document.cookie hides; names only, their values are often session secrets.
  for (const c of (await browser.cookies?.getAll({ url })) ?? [])
    if (c.httpOnly && signals.cookies) signals.cookies[c.name] ??= '';
  const detections = detect(signals, db);
  const vibe = scoreVibe(signals, detections);
  const result = { url: signals.url, detections, headersOk: headers !== null, vibe };
  const entry: Cached = { url, result };
  await browser.storage.session.set({ [key]: entry }).catch(() => {}); // a full quota only skips the cache
  return result;
}
