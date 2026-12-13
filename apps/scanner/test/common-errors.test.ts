// GS-32 Done-when: a test page with planted errors gets every error found, each with a fix tip.
// Real Chromium against a local server; skipped where Chromium isn't installed (CI today).
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { getProbes } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { buildSeo, findErrors } from '@glimstack/engine/sections';
import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { collectPage } from '../src/page/collect.ts';
import { checkLinks } from '../src/page/links.ts';

// No <title>, a script that throws, a console.error, a React hydration error, a missing image and
// script, a broken and a working link. The page is reached through two redirects.
const PAGE = `<!doctype html><html><body>
<img src="/img/logo.png" alt="logo"><script src="/js/missing.js"></script>
<a href="http://site.test/old-page">old</a> <a href="http://site.test/about">about</a>
<script>console.error('Payment widget failed to start');
console.error('Error: Minified React error #418; visit https://react.dev/errors/418');
undefinedFunction();</script>
</body></html>`;

describe.skipIf(!existsSync(chromium.executablePath()))('planted errors, end to end', () => {
  let server: Server;
  let browser: Browser;
  let base = '';
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/') return res.writeHead(301, { location: '/start' }).end();
      if (req.url === '/start') return res.writeHead(302, { location: '/page' }).end();
      if (req.url === '/page') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
      if (req.url === '/about') return res.writeHead(200).end('ok');
      res.writeHead(404).end('not found');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    browser = await chromium.launch();
  });
  afterAll(async () => {
    await browser?.close();
    await new Promise<void>((r) => server.close(() => r()));
  });

  test('every planted error is found, each with a tip', async () => {
    const page = await browser.newPage();
    const { signals, timings } = await collectPage(page, `${base}/`, getProbes(defaultDb()));
    const links = await checkLinks(signals.url, signals.links ?? [], {
      resolve: async () => ['127.0.0.1'],
      testOnly: { allowAddress: () => true, connectPort: Number(new URL(base).port) },
    });
    const errors = findErrors({
      signals,
      detections: [],
      timings,
      seo: buildSeo({ html: signals.html ?? '', meta: signals.meta ?? {} }),
      brokenLinks: links.broken,
      linksChecked: links.checked,
    });
    const by = Object.fromEntries(errors.map((e) => [e.type, e]));
    expect(Object.keys(by).sort()).toEqual([
      'broken-link',
      'failed-request',
      'framework-warning',
      'js-error',
      'redirect-chain',
      'seo-no-title',
    ]);
    for (const e of errors) expect(e.tip).toBeTruthy();
    expect(by['js-error']?.items.join('\n')).toMatch(/undefinedFunction is not defined/);
    expect(by['js-error']?.items.join('\n')).toMatch(/Payment widget failed to start/);
    expect(by['framework-warning']?.title).toBe('1 React warning');
    expect(by['failed-request']?.items.sort()).toEqual([
      `404 ${base}/img/logo.png`,
      `404 ${base}/js/missing.js`,
    ]);
    expect(by['broken-link']?.items).toEqual(['404 http://site.test/old-page']);
    expect(by['redirect-chain']?.count).toBe(2);
    await page.close();
  }, 30_000);
});
