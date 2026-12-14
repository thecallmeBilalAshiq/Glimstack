// Case-file look (GS-33), compare mode and the share card (GS-34). Pages and the image route run
// against real Postgres and are skipped when DATABASE_URL is unset.
import { gradeReport, type Report } from '@glimstack/engine';
import postgres from 'postgres';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import ComparePage, { generateMetadata as compareMeta } from '../app/compare/[a]/[b]/page.tsx';
import CompareWith from '../app/compare/[a]/page.tsx';
import { GET as ogImage } from '../app/og/[...domains]/route.tsx';
import { GradeCard, StackAnatomy } from '../app/site/[domain]/case-file.tsx';
import { generateMetadata as siteMeta } from '../app/site/[domain]/page.tsx';
import { anatomy, caseLabel, gradeOf, verdict } from '../lib/case.ts';

vi.mock('next/server', async (orig) => ({
  ...(await orig<object>()),
  connection: async () => {}, // the real one needs a Next request scope
}));

const render = (el: ReactElement) => renderToString(el).replaceAll('<!-- -->', '');
const ok = (data: unknown) => ({ status: 'ok' as const, data });
const report = (sections: Report['sections']): Report => ({
  reportVersion: 1,
  url: 'https://example.com/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '2026-12-13T10:00:00.000Z',
  finishedAt: '2026-12-13T10:00:09.000Z',
  sections,
});
const tech = (slug: string, name: string, categories: string[], version: string | null = null) => ({
  slug,
  name,
  categories,
  version,
  confidence: 100,
  evidence: [],
});
const evil = '<img src=x onerror=alert(1)>';
const stack = report({
  A: ok([
    tech('cloudflare', 'Cloudflare', ['CDN']),
    tech('nginx', 'Nginx', ['Web servers', 'Reverse proxies']),
    tech('next-js', 'Next.js', ['JavaScript frameworks', 'Web servers', 'Web frameworks']),
    tech('react', 'React', ['JavaScript frameworks']),
    tech('jquery', evil, ['JavaScript libraries'], '1.12.4'),
    tech('google-analytics', 'Google Analytics', ['Analytics']),
    tech('stripe', 'Stripe', ['Payment processors']),
    tech('vercel', 'Vercel', ['PaaS']),
  ]),
  B: ok({
    addresses: [
      { ip: '1.1.1.1', provider: 'Cloudflare, Inc.' },
      { ip: '1.0.0.1', provider: null },
    ],
  }),
  C: ok({ cdn: ['Cloudflare'], waf: [], evidence: [] }),
});

test('case label pads the domain id to six digits', () => {
  expect(caseLabel(123)).toBe('Case #000123');
  expect(caseLabel(1234567)).toBe('Case #1234567');
});

test('gradeOf keeps the stored grade and grades older reports on the fly', () => {
  const stored = { ...stack, grade: { letter: 'B', score: 80, subScores: [] } } as Report;
  expect(gradeOf(stored)).toBe(stored.grade);
  expect(gradeOf(stack)).toEqual(gradeReport(stack));
});

test('stack anatomy: every layer, each technology once in its most telling layer, plus B and C', () => {
  expect(anatomy(stack)).toEqual([
    { layer: 'Hosting', items: ['Cloudflare, Inc.', 'Vercel'] },
    { layer: 'CDN', items: ['Cloudflare'] }, // C and A agree: shown once
    { layer: 'Server', items: ['Nginx'] },
    { layer: 'Framework', items: ['Next.js'] }, // not under Server or Frontend
    { layer: 'Frontend', items: ['React', evil] },
    { layer: 'Analytics & marketing', items: ['Google Analytics'] },
    { layer: 'Payments', items: ['Stripe'] },
  ]);
  expect(
    anatomy(report({ A: { status: 'blocked', reason: 'x' } })).every((l) => !l.items.length),
  ).toBe(true);
});

describe('verdict cards', () => {
  const v = (id: Parameters<typeof verdict>[0], data: unknown) => {
    const r = report({ [id]: ok(data) });
    return verdict(id, r, gradeReport(r));
  };
  test('sections behind a sub-score take its score and first reason', () => {
    expect(v('K', { trackers: [], consentManager: [], trackingCookiesBeforeConsent: [] })).toEqual({
      tone: 'good',
      text: 'Privacy 100/100. No trackers found',
    });
    const seo = v('I', { title: 't', h1: [] });
    expect(seo).toEqual({ tone: 'bad', text: 'SEO 35/100. No meta description (−15)' });
    expect(v('J', { loadMs: 7000, bytes: 0, requests: 1, thirdPartyShare: 0 })?.tone).toBe('warn');
  });
  test.each([
    ['C', { cdn: ['Fastly'] }, 'good', 'Served through Fastly'],
    ['C', { cdn: [] }, 'warn', 'No CDN found: visitors far away wait longer'],
    [
      'E',
      { dmarc: { policy: 'quarantine' } },
      'good',
      'DMARC p=quarantine: spoofed email gets stopped',
    ],
    ['E', { dmarc: { policy: 'none' } }, 'warn', 'Email from this domain can be spoofed'],
    ['G', { daysLeft: -2, valid: false }, 'bad', 'The certificate has expired'],
    ['G', { daysLeft: 40, valid: false }, 'bad', 'Browsers do not trust this certificate'],
    ['G', { daysLeft: 3, valid: true }, 'warn', 'The certificate expires in 3 days'],
    ['G', { daysLeft: 90, valid: true }, 'good', 'Valid certificate, 90 days left'],
    ['H', { grade: 'B' }, 'good', 'Security headers grade B'],
    ['H', { grade: 'D' }, 'warn', 'Security headers grade D'],
    ['H', { grade: 'F' }, 'bad', 'Security headers grade F'],
    ['S', { errors: [{}, {}] }, 'warn', '2 kinds of error found, each with a fix'],
    ['S', { errors: [] }, 'good', 'No common errors found'],
  ] as const)('%s %j → %s', (id, data, tone, text) => {
    expect(v(id, data)).toEqual({ tone, text });
  });
  test('no verdict for descriptive sections, missing data, or sections that did not run', () => {
    expect(v('B', { addresses: [] })).toBeNull();
    expect(v('G', {})).toBeNull();
    expect(v('H', {})).toBeNull();
    expect(v('E', { dmarc: null, unknown: ['DMARC'] })).toBeNull(); // DNS didn't answer (GS-36)
    const failed = report({ R: { status: 'unavailable', reason: 'x' } });
    expect(verdict('R', failed, gradeReport(failed))).toBeNull();
  });
});

test('grade card and anatomy render hostile names as text, and say what is not measured', () => {
  const html = render(
    <>
      <GradeCard grade={gradeReport(stack)} />
      <StackAnatomy layers={anatomy(stack)} />
    </>,
  );
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  expect(html).toContain('Outdated: &lt;img src=x onerror=alert(1)&gt; 1.12.4 (−10)');
  expect(html).toContain('<span class="muted">not measured</span>');
  expect(html).toContain('class="letter letter-A">A<span class="visually-hidden">, 90 out of 100');
  const empty = render(<GradeCard grade={gradeReport(report({}))} />);
  expect(empty).toContain('class="letter letter-none">?<span class="visually-hidden">: not graded');
});

const adminUrl = process.env.DATABASE_URL;
describe.skipIf(!adminUrl)('compare page and share card (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  const other = report({
    A: ok([
      tech('react', 'React', ['JavaScript frameworks']),
      tech('shopify', 'Shopify', ['Ecommerce']),
    ]),
    I: ok({
      title: 'x',
      description: 'y',
      h1: ['z'],
      canonical: 'c',
      robotsTxt: true,
      sitemap: { found: true },
      openGraph: { a: 'b' },
      jsonLdTypes: ['x'],
    }),
  });

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    vi.stubEnv('DATABASE_URL', db.url); // lib/db.ts opens its pool on first use, after this
    for (const [host, r] of [
      ['a.example', stack],
      ['b.example', other],
    ] as const) {
      const [d] = await sql`insert into domains (hostname) values (${host}) returning id`;
      await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
                values (${d?.id}, 'x', 'done', ${sql.json(r as never)}, now())`;
    }
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await sql?.end();
    await db?.drop();
  });

  const pair = (a: string, b: string) => ({ params: Promise.resolve({ a, b }) });

  test('two scanned domains side by side; better scores and one-sided technologies marked', async () => {
    const html = render(await ComparePage(pair('a.example', 'b.example')));
    expect(html).toContain('<th scope="col"><a href="/site/a.example">a.example</a></th>');
    expect(html).toContain('<mark>100/100<span class="visually-hidden"> (better)</span></mark>'); // b's SEO
    expect(html).toContain('<mark>Stripe</mark>'); // only a has payments
    expect(html).toMatch(/<td>(<span>)?React(<\/span>)?/); // both use React: not marked
    expect(html).not.toContain('<mark>React</mark>');
    expect(html).toContain('<dt>Only b.example</dt><dd>Shopify</dd>');
    expect(html).toContain('<dt>Both</dt><dd>React</dd>');
    expect(html).not.toContain('<img');
  });

  test('an unscanned side gets a Scan now link instead of a comparison', async () => {
    const html = render(await ComparePage(pair('a.example', 'new.example')));
    expect(html).toContain('<a href="/site/new.example?scan=1">Scan now</a>');
    expect(html).toContain('<a href="/site/a.example">a.example</a> is ready.');
    expect(html).not.toContain('<table');
  });

  test('non-canonical and invalid domains redirect or 404; the form lands on the pair', async () => {
    await expect(ComparePage(pair('A.Example', 'b.example'))).rejects.toMatchObject({
      digest: expect.stringContaining('/compare/a.example/b.example'),
    });
    await expect(ComparePage(pair('localhost', 'b.example'))).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    });
    const form = (a: string, w?: string) =>
      CompareWith({ params: Promise.resolve({ a }), searchParams: Promise.resolve({ with: w }) });
    await expect(form('a.example', 'https://B.example/x')).rejects.toMatchObject({
      digest: expect.stringContaining('/compare/a.example/b.example'),
    });
    await expect(form('a.example', '10.0.0.1')).rejects.toMatchObject({
      digest: expect.stringContaining('/site/a.example'),
    });
  });

  test('metadata points link previews at the share card; compare pages are noindex', async () => {
    const site = await siteMeta({
      params: Promise.resolve({ domain: 'a.example' }),
      searchParams: Promise.resolve({}),
    });
    expect(site.openGraph?.images).toEqual(['/og/a.example']);
    expect(site.twitter).toEqual({ card: 'summary_large_image' });
    const cmp = await compareMeta(pair('a.example', 'b.example'));
    expect(cmp.openGraph?.images).toEqual(['/og/a.example/b.example']);
    expect(cmp.robots).toEqual({ index: false });
  });

  const og = (...domains: string[]) =>
    ogImage(new Request('http://localhost/og'), { params: Promise.resolve({ domains }) });

  test('share card: a PNG for one or two domains, also unscanned; 404 otherwise', async () => {
    for (const d of [['a.example'], ['a.example', 'b.example'], ['never-scanned.example']]) {
      const res = await og(...d);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
      const png = new Uint8Array(await res.arrayBuffer());
      expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    }
    for (const d of [['a.example', 'b.example', 'c.example'], ['127.0.0.1'], [evil]])
      expect((await og(...d)).status).toBe(404);
  }, 30_000);
});
