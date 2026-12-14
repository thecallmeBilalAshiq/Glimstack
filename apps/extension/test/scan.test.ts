import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fake chrome APIs: executeScript runs the collector right here in jsdom, storage is a Map.
const store = new Map<string, unknown>();
const executeScript = vi.fn(
  async ({
    func,
    args,
  }: {
    world: string;
    func: (...a: unknown[]) => unknown;
    args: unknown[];
  }) => [{ result: await func(...args) }],
);
// chrome.cookies exists only while auto-detect's optional permission is granted.
let cookies: { getAll: () => Promise<{ name: string; httpOnly: boolean }[]> } | undefined;
vi.mock('wxt/browser', () => ({
  browser: {
    get cookies() {
      return cookies;
    },
    scripting: { executeScript },
    storage: {
      session: {
        get: async (k: string) => (store.has(k) ? { [k]: store.get(k) } : {}),
        set: vi.fn(async (o: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(o)) store.set(k, v);
        }),
      },
    },
  },
}));

const { browser } = await import('wxt/browser');
const { cacheKey, isRestricted, scanTab } = await import('../src/lib/scan.ts');

describe('isRestricted', () => {
  it.each([
    'chrome://extensions/',
    'chrome-extension://abc/popup.html',
    'about:blank',
    'file:///tmp/a.html',
    'view-source:https://example.com/',
    'https://chrome.google.com/webstore/detail/x',
    'https://chromewebstore.google.com/detail/x',
    'not a url',
  ])('%s is restricted', (url) => expect(isRestricted(url)).toBe(true));

  it.each([
    'https://example.com/',
    'http://localhost:3000/',
    'https://chrome.google.com/intl/en/chrome/',
  ])('%s is allowed', (url) => expect(isRestricted(url)).toBe(false));
});

describe('scanTab', () => {
  beforeEach(() => {
    store.clear();
    cookies = undefined;
    executeScript.mockClear();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
  });

  it('runs both collectors, detects, and caches by tab and URL', async () => {
    (window as unknown as Record<string, unknown>).jQuery = { fn: { jquery: '3.7.1' } };
    const r = await scanTab(7, 'https://a.example/');
    expect(executeScript.mock.calls.map(([c]) => c.world).sort()).toEqual(['ISOLATED', 'MAIN']);
    expect(r.headersOk).toBe(false);
    expect(r.detections.find((d) => d.slug === 'jquery')?.version).toBe('3.7.1');
    // The vibe score (GS-28) comes from the same signals and detections; this jsdom page has no clues.
    expect(r.vibe).toMatchObject({ score: expect.any(Number), clues: expect.any(Array) });
    expect(store.get(cacheKey(7))).toEqual({ url: 'https://a.example/', result: r });

    // Same tab and URL: served from the cache, no new collection.
    expect(await scanTab(7, 'https://a.example/')).toEqual(r);
    expect(executeScript).toHaveBeenCalledTimes(2);
    // Another tab, or another URL in the same tab, scans again.
    await scanTab(8, 'https://a.example/');
    await scanTab(7, 'https://a.example/b');
    expect(executeScript).toHaveBeenCalledTimes(6);
    // One entry per tab: a new URL replaces the old one, so auto-detect can't fill the 10 MB quota.
    expect([...store.keys()].sort()).toEqual([cacheKey(7), cacheKey(8)]);
    expect(store.get(cacheKey(7))).toMatchObject({ url: 'https://a.example/b' });
  });

  it('still returns the result when storage.session is full', async () => {
    vi.mocked(browser.storage.session.set).mockRejectedValueOnce(
      new Error('Session storage quota bytes exceeded. Values were not stored.'),
    );
    const r = await scanTab(7, 'https://a.example/');
    expect(r.url).toBe(location.href);
    expect(store.size).toBe(0);
  });

  it('auto-detect: uses the stored headers (no fetch) and adds HttpOnly cookie names', async () => {
    store.set('headers:7', {
      url: 'https://a.example/',
      headers: { 'x-powered-by': 'Express' },
    });
    cookies = {
      getAll: async () => [
        { name: 'PHPSESSID', httpOnly: true },
        { name: 'laravel_session', httpOnly: false }, // readable ones come from document.cookie
      ],
    };
    const r = await scanTab(7, 'https://a.example/#top');
    expect(fetch).not.toHaveBeenCalled();
    expect(executeScript.mock.calls.find(([c]) => c.world === 'ISOLATED')?.[0].args[2]).toBe(false);
    expect(r.headersOk).toBe(true);
    const slugs = r.detections.map((d) => d.slug);
    expect(slugs).toEqual(expect.arrayContaining(['express', 'php']));
    expect(slugs).not.toContain('laravel');
  });

  it('auto-detect: headers stored for another URL fall back to the page fetch', async () => {
    store.set('headers:7', {
      url: 'https://a.example/old',
      headers: { 'x-powered-by': 'Express' },
    });
    const r = await scanTab(7, 'https://a.example/');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(r.headersOk).toBe(false);
    expect(r.detections.map((d) => d.slug)).not.toContain('express');
  });
});
