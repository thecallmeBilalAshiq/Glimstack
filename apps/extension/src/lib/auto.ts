// Auto-detect mode (PLAN §7 "The big decision: permissions", GS-24). Off by default: it is on
// exactly while Chrome holds these optional permissions, so there is no separate setting to drift.
import { type Browser, browser } from 'wxt/browser';

export const AUTO: Browser.permissions.Permissions = {
  permissions: ['webRequest', 'cookies'],
  origins: ['<all_urls>'],
};

export const isAutoOn = (): Promise<boolean> => browser.permissions.contains(AUTO);

/** The last main-frame response headers of a tab, saved by the service worker. */
export type StoredHeaders = { url: string; headers: Record<string, string> };

export const headersKey = (tabId: number): string => `headers:${tabId}`;

/** webRequest header list → the same shape fetch() gives: lowercase names, repeats joined. */
export function toHeaderRecord(list: { name: string; value?: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { name, value = '' } of list) {
    const k = name.toLowerCase();
    out[k] = k in out ? `${out[k]}, ${value}` : value;
  }
  return out;
}

/** The URL webRequest reports for a document: the tab URL without its #fragment. */
export const documentUrl = (url: string): string => url.split('#')[0] ?? url;
