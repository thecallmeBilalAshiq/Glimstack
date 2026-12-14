import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toHeaderRecord } from '../src/lib/auto.ts';

// A fake chrome: storage.session outlives the "worker"; everything else is rebuilt per start.
type Fn = (...a: never[]) => unknown;
const event = () => {
  const fns: Fn[] = [];
  return {
    fns,
    addListener: (f: Fn) => fns.push(f),
    hasListener: (f: Fn) => fns.includes(f),
    fire: (...a: unknown[]) =>
      Promise.all(fns.map((f) => (f as (...b: unknown[]) => unknown)(...a))),
  };
};
const session = new Map<string, unknown>();
let granted = false;
let browser: ReturnType<typeof fakeBrowser>;
const fakeBrowser = () => ({
  storage: {
    session: {
      get: async (k: string | null) =>
        k === null ? Object.fromEntries(session) : session.has(k) ? { [k]: session.get(k) } : {},
      set: async (o: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(o)) session.set(k, v);
      },
      remove: async (k: string | string[]) => {
        for (const x of [k].flat()) session.delete(x);
      },
    },
  },
  permissions: { contains: async () => granted, onAdded: event(), onRemoved: event() },
  // Chrome only exposes chrome.webRequest while its permission is granted.
  webRequest: granted ? { onHeadersReceived: event() } : undefined,
  tabs: { onUpdated: event(), onRemoved: event(), query: async () => [{ id: 1 }, { id: 2 }] },
  action: { setBadgeText: vi.fn(async () => {}) },
});
vi.mock('wxt/browser', () => ({
  get browser() {
    return browser;
  },
}));
const scanTab = vi.fn(async () => ({ url: '', detections: [{}, {}, {}], headersOk: true }));
vi.mock('../src/lib/scan.ts', () => ({
  cacheKey: (tabId: number) => `scan:${tabId}`,
  isRestricted: (u: string) => !u.startsWith('http'),
  scanTab,
}));

/** A fresh service-worker start: new APIs and listeners, same session storage. */
async function startWorker() {
  browser = fakeBrowser();
  vi.resetModules();
  (await import('../src/entrypoints/background.ts')).default.main?.();
  return browser;
}
const headersEvent = (tabId: number, url: string) => ({
  tabId,
  url,
  responseHeaders: [
    { name: 'X-Powered-By', value: 'Express' },
    { name: 'Vary', value: 'Accept' },
    { name: 'vary', value: 'Origin' },
  ],
});
const flush = () => new Promise((r) => setTimeout(r));

beforeEach(() => {
  session.clear();
  scanTab.mockClear();
  granted = false;
});

describe('toHeaderRecord', () => {
  it('lowercases names and joins repeats like fetch()', () => {
    expect(toHeaderRecord(headersEvent(1, '').responseHeaders)).toEqual({
      'x-powered-by': 'Express',
      vary: 'Accept, Origin',
    });
  });
});

describe('background, auto-detect off (the default)', () => {
  it('listens to no headers and no tab events, so nothing wakes the worker', async () => {
    const b = await startWorker();
    expect(b.webRequest).toBeUndefined();
    expect(b.tabs.onUpdated.fns).toHaveLength(0);
    expect(b.tabs.onRemoved.fns).toHaveLength(0);
  });

  it('starts listening once the permissions are granted, without double listeners', async () => {
    const b = await startWorker();
    granted = true;
    b.webRequest = { onHeadersReceived: event() };
    await b.permissions.onAdded.fire();
    await b.permissions.onAdded.fire();
    expect(b.webRequest.onHeadersReceived.fns).toHaveLength(1);
    expect(b.tabs.onUpdated.fns).toHaveLength(1);
  });
});

describe('background, auto-detect on', () => {
  beforeEach(() => {
    granted = true;
  });

  it('stores main-frame headers per tab, skips non-tab requests, forgets closed tabs', async () => {
    const b = await startWorker();
    session.set('scan:5', {});
    await b.webRequest?.onHeadersReceived.fire(headersEvent(5, 'https://a.example/'));
    await b.webRequest?.onHeadersReceived.fire(headersEvent(-1, 'https://sw.example/'));
    await flush();
    expect([...session.keys()]).toEqual(['scan:5', 'headers:5']);
    expect(session.get('headers:5')).toEqual({
      url: 'https://a.example/',
      headers: { 'x-powered-by': 'Express', vary: 'Accept, Origin' },
    });
    await b.tabs.onRemoved.fire(5);
    expect(session.size).toBe(0);
  });

  it('keeps headers for open tabs across a service-worker restart', async () => {
    const first = await startWorker();
    await first.webRequest?.onHeadersReceived.fire(headersEvent(5, 'https://a.example/'));
    await flush();
    const second = await startWorker();
    expect(second.webRequest?.onHeadersReceived.fns).toHaveLength(1); // re-registered on start
    expect(session.get('headers:5')).toMatchObject({ url: 'https://a.example/' });
    await second.webRequest?.onHeadersReceived.fire(headersEvent(6, 'https://b.example/'));
    await flush();
    expect([...session.keys()].sort()).toEqual(['headers:5', 'headers:6']);
  });

  it('badges the tech count when a page completes, and clears it when the next one loads', async () => {
    const b = await startWorker();
    await b.tabs.onUpdated.fire(3, { status: 'complete' }, { url: 'https://a.example/' });
    expect(scanTab).toHaveBeenCalledWith(3, 'https://a.example/');
    expect(b.action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 3, text: '3' });
    await b.tabs.onUpdated.fire(3, { status: 'loading' }, { url: 'https://b.example/' });
    expect(b.action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 3, text: '' });

    scanTab.mockResolvedValueOnce({ url: '', detections: [], headersOk: true });
    await b.tabs.onUpdated.fire(3, { status: 'complete' }, { url: 'https://b.example/' });
    expect(b.action.setBadgeText).toHaveBeenLastCalledWith({ tabId: 3, text: '' });
  });

  it('skips restricted pages and survives a failed scan', async () => {
    const b = await startWorker();
    await b.tabs.onUpdated.fire(3, { status: 'complete' }, { url: 'chrome://settings/' });
    expect(scanTab).not.toHaveBeenCalled();
    scanTab.mockRejectedValueOnce(new Error('tab closed'));
    await b.tabs.onUpdated.fire(3, { status: 'complete' }, { url: 'https://a.example/' });
    expect(b.action.setBadgeText).not.toHaveBeenCalled();
  });

  it('ignores tab updates once turned off in a running worker', async () => {
    const b = await startWorker();
    granted = false;
    await b.tabs.onUpdated.fire(3, { status: 'complete' }, { url: 'https://a.example/' });
    expect(scanTab).not.toHaveBeenCalled();
    expect(b.action.setBadgeText).not.toHaveBeenCalled();
  });

  it('turning it off clears saved headers and every badge, and keeps the scan cache', async () => {
    const b = await startWorker();
    session.set('headers:1', {});
    session.set('headers:2', {});
    session.set('scan:1', {});
    await b.permissions.onRemoved.fire();
    expect([...session.keys()]).toEqual(['scan:1']);
    expect(b.action.setBadgeText.mock.calls).toEqual([
      [{ tabId: 1, text: '' }],
      [{ tabId: 2, text: '' }],
    ]);
  });
});
