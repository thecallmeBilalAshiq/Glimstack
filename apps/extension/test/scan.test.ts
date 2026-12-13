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
vi.mock('wxt/browser', () => ({
  browser: {
    scripting: { executeScript },
    storage: {
      session: {
        get: async (k: string) => (store.has(k) ? { [k]: store.get(k) } : {}),
        set: async (o: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(o)) store.set(k, v);
        },
      },
    },
  },
}));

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
    executeScript.mockClear();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
  });

  it('runs both collectors, detects, and caches by tab and URL', async () => {
    (window as unknown as Record<string, unknown>).jQuery = { fn: { jquery: '3.7.1' } };
    const r = await scanTab(7, 'https://a.example/');
    expect(executeScript.mock.calls.map(([c]) => c.world).sort()).toEqual(['ISOLATED', 'MAIN']);
    expect(r.headersOk).toBe(false);
    expect(r.detections.find((d) => d.slug === 'jquery')?.version).toBe('3.7.1');
    expect(store.get(cacheKey(7, 'https://a.example/'))).toEqual(r);

    // Same tab and URL: served from the cache, no new collection.
    expect(await scanTab(7, 'https://a.example/')).toEqual(r);
    expect(executeScript).toHaveBeenCalledTimes(2);
    // Another tab, or another URL in the same tab, scans again.
    await scanTab(8, 'https://a.example/');
    await scanTab(7, 'https://a.example/b');
    expect(executeScript).toHaveBeenCalledTimes(6);
  });
});
