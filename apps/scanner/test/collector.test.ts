// The page collector's browser lifecycle, against real Chromium; skipped where it isn't installed.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { closeBrowser, getBrowser, pageCollector } from '../src/page/collector.ts';

// No real DNS or network: every host counts as public, safeFetch (robots, sitemap) finds nothing.
vi.mock('@glimstack/url-safety', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@glimstack/url-safety')>()),
  resolvePublic: vi.fn(async () => ['93.184.215.14']),
  safeFetch: vi.fn(async () => {
    throw new Error('no network in tests');
  }),
}));

describe.skipIf(!existsSync(chromium.executablePath()))('page collector browser', () => {
  let server: Server;
  let url = '';
  beforeAll(async () => {
    server = createServer((_, res) => res.end('<title>t</title>'));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  });
  afterAll(async () => {
    await closeBrowser();
    server?.close();
  });

  test('a crashed Chromium is replaced on the next scan', async () => {
    const first = await getBrowser();
    const gone = new Promise((r) => first.once('disconnected', r));
    const cdp = await first.newBrowserCDPSession();
    void cdp.send('Browser.crash').catch(() => {}); // Chromium dies, as on an OOM kill
    await gone;
    const next = await getBrowser();
    expect(next).not.toBe(first);
    expect(next.isConnected()).toBe(true);
  });

  test('a scan that timed out before its context opened stops and leaves no context', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(pageCollector(null).run(url, ctrl.signal)).rejects.toThrow(/aborted/);
    expect((await getBrowser()).contexts()).toHaveLength(0);
  });

  test("SIGTERM leaves Chromium running for main.ts's drain", async () => {
    const script = fileURLToPath(new URL('./fixtures/sigterm-browser.ts', import.meta.url));
    const { stdout } = await promisify(execFile)(process.execPath, [script], { timeout: 30_000 });
    expect(stdout.trim()).toBe('connected');
  }, 40_000);
});
