// Auto-detect mode's service worker (GS-24). It does nothing until the user grants the optional
// permissions. MV3 kills it when idle, so it keeps no state in memory (PLAN §7 "MV3 gotchas"):
// listeners are registered on every start, and headers live in storage.session.
import { type Browser, browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { headersKey, isAutoOn, type StoredHeaders, toHeaderRecord } from '../lib/auto.ts';
import { cacheKey, isRestricted, scanTab } from '../lib/scan.ts';

function saveHeaders(d: Browser.webRequest.OnHeadersReceivedDetails): undefined {
  if (d.tabId < 0) return; // not from a tab (prerender, service worker)
  const entry: StoredHeaders = { url: d.url, headers: toHeaderRecord(d.responseHeaders ?? []) };
  void browser.storage.session.set({ [headersKey(d.tabId)]: entry });
}

/**
 * chrome.webRequest exists only while auto-detect's permission is granted, so its presence says the
 * mode is on. Runs on every start and on grant; while off, no tab event wakes the worker.
 */
function listen() {
  const ev = browser.webRequest?.onHeadersReceived;
  if (!ev || ev.hasListener(saveHeaders)) return;
  ev.addListener(saveHeaders, { urls: ['<all_urls>'], types: ['main_frame'] }, ['responseHeaders']);
  browser.tabs.onUpdated.addListener(onTabUpdated);
  browser.tabs.onRemoved.addListener(forgetTab);
}

function forgetTab(tabId: number) {
  void browser.storage.session.remove([headersKey(tabId), cacheKey(tabId)]);
}

const badge = (tabId: number, text: string) =>
  browser.action.setBadgeText({ tabId, text }).catch(() => {}); // the tab may be gone

async function onTabUpdated(tabId: number, change: { status?: string }, tab: Browser.tabs.Tab) {
  if (!change.status || !(await isAutoOn())) return;
  if (change.status === 'loading') return badge(tabId, ''); // no stale count from the last page
  if (change.status !== 'complete' || !tab.url || isRestricted(tab.url)) return;
  try {
    const { detections } = await scanTab(tabId, tab.url);
    await badge(tabId, detections.length ? String(detections.length) : '');
  } catch {} // the page navigated or closed mid-scan; its next load scans again
}

/** The toggle went off (or the user revoked access in chrome://extensions): forget everything. */
async function turnedOff() {
  const all = await browser.storage.session.get(null);
  await browser.storage.session.remove(Object.keys(all).filter((k) => k.startsWith('headers:')));
  for (const t of await browser.tabs.query({})) if (t.id !== undefined) await badge(t.id, '');
}

export default defineBackground(() => {
  listen();
  browser.permissions.onAdded.addListener(listen);
  browser.permissions.onRemoved.addListener(turnedOff);
});
