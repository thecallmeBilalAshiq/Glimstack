// GS-26 / GS-32 scanner pieces: PageSpeed Insights, link checking, and sections F, L, N, S.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { DAILY_LIMIT, pageSpeedCollector, parsePageSpeed } from '../src/collectors/pagespeed.ts';
import { extraSections } from '../src/extras.ts';
import { checkLinks } from '../src/page/links.ts';

/** The shape PSI v5 returns with our `fields` filter (values from a real mobile run). */
const PSI = {
  loadingExperience: {
    metrics: {
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2216, category: 'FAST' },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5, category: 'FAST' },
      INTERACTION_TO_NEXT_PAINT: { percentile: 131, category: 'FAST' },
      FIRST_CONTENTFUL_PAINT_MS: { percentile: 1500, category: 'FAST' },
      EXPERIMENTAL_TIME_TO_FIRST_BYTE: { percentile: 640, category: 'FAST' },
    },
  },
  lighthouseResult: {
    categories: { performance: { score: 0.87 } },
    audits: {
      'largest-contentful-paint': { numericValue: 3012.4 },
      'cumulative-layout-shift': { numericValue: 0.0123 },
      'total-blocking-time': { numericValue: 154.9 },
      'first-contentful-paint': { numericValue: 1201 },
      'server-response-time': { numericValue: 88.2 },
    },
  },
};

describe('PageSpeed Insights', () => {
  test('field CLS comes ×100; lab numbers are rounded; missing parts are left out', () => {
    expect(parsePageSpeed(PSI)).toEqual({
      score: 87,
      field: { lcp: 2216, cls: 0.05, inp: 131, fcp: 1500, ttfb: 640 },
      lab: { lcp: 3012, cls: 0.012, tbt: 155, fcp: 1201, ttfb: 88 },
    });
    expect(parsePageSpeed({})).toEqual({ score: null, field: null, lab: {} });
    expect(parsePageSpeed(null)).toEqual({ score: null, field: null, lab: {} });
  });

  test('asks for the page with the key and a field filter; a 429 stops calls for the day', async () => {
    const asked: string[] = [];
    let status = 200;
    const c = pageSpeedCollector('k3y', async (u) => {
      asked.push(u);
      return { status, json: PSI };
    });
    const signal = new AbortController().signal;
    const out = await c.run('https://example.com/', signal);
    expect(out.facts?.vitals?.score).toBe(87);
    const q = new URL(asked[0] ?? '').searchParams;
    expect([q.get('url'), q.get('key'), q.get('strategy')]).toEqual([
      'https://example.com/',
      'k3y',
      'mobile',
    ]);
    expect(q.get('fields')).toContain('loadingExperience/metrics');
    status = 429;
    await expect(c.run('https://example.com/', signal)).rejects.toThrow('answered 429');
    await expect(c.run('https://example.com/', signal)).rejects.toThrow('quota used up');
    expect(asked).toHaveLength(2);
  });

  test('stops at the daily limit without asking Google', async () => {
    let calls = 0;
    const c = pageSpeedCollector('k', async () => {
      calls++;
      return { status: 200, json: {} };
    });
    const signal = new AbortController().signal;
    for (let i = 0; i < DAILY_LIMIT; i++) await c.run('https://e.com/', signal);
    await expect(c.run('https://e.com/', signal)).rejects.toThrow('quota');
    expect(calls).toBe(DAILY_LIMIT);
  });
});

describe('checkLinks (through safeFetch, against a local server)', () => {
  let server: Server;
  const seen: string[] = [];
  let opts: Parameters<typeof checkLinks>[2];
  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      if (req.url === '/no-head' && req.method === 'HEAD') return res.writeHead(405).end();
      const code = {
        '/ok': 200,
        '/no-head': 200,
        '/gone': 410,
        '/missing': 404,
        '/down': 503,
        '/private': 403,
      }[req.url ?? ''];
      res.writeHead(code ?? 200).end(req.method === 'HEAD' ? undefined : 'x');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    opts = {
      resolve: async (host) => {
        if (host === 'gone.test')
          throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' });
        return ['127.0.0.1'];
      },
      testOnly: { allowAddress: () => true, connectPort: port },
    };
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  test('404/410/5xx and unknown hosts are broken; 403, HEAD-refusers and odd schemes are not', async () => {
    const r = await checkLinks(
      'http://site.test/',
      [
        'http://site.test/',
        'http://site.test/#top',
        'http://site.test/ok',
        'http://site.test/ok#x',
        'http://site.test/no-head',
        'http://site.test/gone',
        'http://site.test/missing',
        'http://site.test/down',
        'http://site.test/private',
        'http://gone.test/',
        'mailto:info@site.test',
        'javascript:void(0)',
      ],
      opts,
    );
    expect(r.checked).toBe(7); // the page itself, fragments and non-http links are skipped
    expect(r.broken).toEqual([
      { url: 'http://gone.test/', error: 'host not found' },
      { url: 'http://site.test/down', status: 503 },
      { url: 'http://site.test/gone', status: 410 },
      { url: 'http://site.test/missing', status: 404 },
    ]);
    expect(seen).toContain('GET /no-head'); // fell back from HEAD
    expect(seen).not.toContain('GET /ok'); // HEAD was enough
  });

  test('stops at 50 links and at the deadline', async () => {
    const many = Array.from({ length: 80 }, (_, i) => `http://site.test/ok?${i}`);
    expect((await checkLinks('http://site.test/', many, opts)).checked).toBe(50);
    expect((await checkLinks('http://site.test/', many, { ...opts, deadlineMs: 0 })).checked).toBe(
      0,
    );
  });
});

describe('extraSections', () => {
  const none = async () => ({ checked: 0, broken: [] });
  test('a blocked page passes its status to L, N and S; F follows D', async () => {
    const blocked = { status: 'blocked', reason: 'bot challenge' } as const;
    const out = await extraSections(
      'https://x.test/',
      { A: blocked, D: { status: 'unavailable', reason: 'timeout' } },
      {},
      {},
      none,
    );
    expect(out).toEqual({
      F: { status: 'unavailable', reason: 'timeout' },
      L: blocked,
      N: blocked,
      S: blocked,
    });
    expect(await extraSections('https://x.test/', {}, {}, {}, none)).toEqual({});
  });

  test('an ok scan builds F, L, N and S from the page signals', async () => {
    const out = await extraSections(
      'https://x.test/',
      {
        A: { status: 'ok', data: [] },
        D: { status: 'ok', data: {} },
        I: { status: 'ok', data: { title: null, sitemap: null } },
      },
      {
        url: 'https://www.x.test/',
        dns: { txt: ['google-site-verification=1'] },
        xhr: ['www.x.test', 'www.googletagmanager.com'],
        links: ['https://x.com/xtest', 'mailto:hello@x.test', 'tel:+15550000000'],
        consoleErrors: ['boom'],
      },
      {},
      async () => ({ checked: 3, broken: [{ url: 'https://www.x.test/old', status: 404 }] }),
    );
    const data = (id: keyof typeof out) => (out[id]?.status === 'ok' ? out[id].data : null);
    expect(data('F')).toEqual({
      services: [{ name: 'Google Search Console', record: 'google-site-verification=1' }],
    });
    expect(data('L')).toEqual({
      owners: [{ owner: 'Google', hosts: ['www.googletagmanager.com'] }],
      hosts: 1,
    });
    expect(data('N')).toEqual({
      social: [{ network: 'X', url: 'https://x.com/xtest' }],
      emails: ['hello@x.test'],
      phones: ['+15550000000'],
    });
    const s = data('S') as { errors: { type: string }[]; linksChecked: number };
    expect(s.errors.map((e) => e.type)).toEqual(['js-error', 'broken-link', 'seo-no-title']);
    expect(s.linksChecked).toBe(3);
  });
});
