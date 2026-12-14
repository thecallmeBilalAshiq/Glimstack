// Report page rendering (GS-22): the 20 fixture sites end to end through Postgres, and hostile page data.
import { readdirSync, readFileSync } from 'node:fs';
import { detect, type Report, type Signals } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import postgres from 'postgres';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { GradeCard, StackAnatomy } from '../app/site/[domain]/case-file.tsx';
import { detectionsOf, ReportView } from '../app/site/[domain]/report.tsx';
import { anatomy, caseLabel, gradeOf } from '../lib/case.ts';
import { toCsv } from '../lib/export.ts';
import { loadSite } from '../lib/scans.ts';

const adminUrl = process.env.DATABASE_URL;
const fixtures = new URL('../../../packages/engine/test/fixtures/', import.meta.url);
const names = readdirSync(fixtures)
  .filter((f) => f.endsWith('.signals.json'))
  .map((f) => f.replace('.signals.json', ''));

/** How React escapes text, to look for a value in the HTML. */
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');

/** Server HTML without React's `<!-- -->` text separators, so assertions read like the page. */
const render = (el: ReactElement) => renderToString(el).replaceAll('<!-- -->', '');

const base = {
  reportVersion: 1,
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '2026-12-13T10:00:00.000Z',
  finishedAt: '2026-12-13T10:00:09.000Z',
} as const;

/** Shapes from apps/scanner collectors, plus each non-ok status. */
const otherSections: Report['sections'] = {
  B: { status: 'unavailable', reason: 'timed out after 5000 ms' },
  C: { status: 'blocked', reason: 'bot challenge' },
  D: {
    status: 'ok',
    data: {
      a: ['93.184.215.14'],
      aaaa: [],
      cname: [],
      mx: [{ exchange: 'mx.example.net', priority: 10 }],
      ns: ['ns1.example.net'],
      txt: ['v=spf1 include:_spf.google.com ~all'],
      caa: [],
      dmarc: ['v=DMARC1; p=reject'],
    },
  },
  E: {
    status: 'ok',
    data: {
      provider: 'Google Workspace',
      spf: { record: 'v=spf1 include:_spf.google.com ~all', includes: [], all: '~all' },
      sendingServices: ['Google Workspace'],
      dmarc: { record: 'v=DMARC1; p=reject', policy: 'reject' },
    },
  },
  G: {
    status: 'ok',
    data: {
      issuer: "Let's Encrypt",
      subject: 'example.com',
      validFrom: 'Nov 1 00:00:00 2026 GMT',
      validTo: 'Jan 30 00:00:00 2027 GMT',
      daysLeft: 48,
      protocol: 'TLSv1.3',
      valid: true,
    },
  },
  O: { status: 'ok', data: { path: 'x/y.png' } },
};

describe.skipIf(!adminUrl)('the 20 fixture-site reports render (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });

  test('there are 20 fixtures', () => expect(names).toHaveLength(20));

  test.each(names)('%s', async (name) => {
    const signals: Signals = JSON.parse(
      readFileSync(new URL(`${name}.signals.json`, fixtures), 'utf8'),
    );
    const hostname = new URL(signals.url).hostname;
    const detections = detect(signals, defaultDb());
    const report: Report = {
      ...base,
      url: signals.url,
      sections: { A: { status: 'ok', data: detections }, ...otherSections },
    };
    const [d] = await sql`insert into domains (hostname) values (${hostname}) returning id`;
    await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
              values (${d?.id}, 'x', 'done', ${sql.json(report as never)}, now())`;
    await sql`insert into domain_technologies (domain_id, technology, version, first_seen, last_seen, removed_at)
              values (${d?.id}, ${detections[0]?.slug ?? 'x'}, null, now(), now(), null),
                     (${d?.id}, 'old-tech', '1.0', now() - interval '9 days', now() - interval '2 days', now() - interval '1 day')
`;

    const site = await loadSite(sql, hostname);
    expect(site).toMatchObject({ pendingId: null, lastFailed: false });
    expect(site.report).toEqual(report);
    const html = render(<ReportView report={site.report as Report} history={site.history} />);

    expect(detections.length).toBeGreaterThan(0);
    for (const t of detections) expect(html).toContain(esc(t.name));
    for (const [id, title] of [
      ['A', 'Technologies'],
      ['D', 'DNS'],
      ['G', 'SSL/TLS'],
      ['O', 'Screenshot'],
      ['P', 'Stack history'],
    ] as const)
      expect(html).toContain(`<span class="sec-id">${id}</span> ${esc(title)}`);
    expect(html).toContain('Unavailable: timed out after 5000 ms');
    expect(html).toContain('Blocked: bot challenge');
    expect(html).toContain('Not collected in this scan.'); // H–M aren't in these reports
    expect(html).toContain('10 mx.example.net');
    expect(html).toMatch(/old-tech 1\.0: added .*, removed 20/); // unknown slugs show as-is

    // The case-file look (GS-33): case number, grade card, stack anatomy, clues, verdict cards.
    expect(caseLabel(site.caseNo ?? -1)).toMatch(/^Case #\d{6}$/);
    const grade = gradeOf(site.report as Report);
    expect(grade.letter).toMatch(/^[A-F]$/); // freshness from A and G; the rest weighted out
    expect(grade.note).toMatch(/^Security, Performance, SEO, Privacy not measured/);
    const look = render(
      <>
        <GradeCard grade={grade} />
        <StackAnatomy layers={anatomy(site.report as Report)} />
      </>,
    );
    expect(look).toContain(`class="letter letter-${grade.letter}">${grade.letter}<`);
    for (const layer of ['Hosting', 'CDN', 'Server', 'Framework', 'Frontend', 'Payments'])
      expect(look).toContain(`<span class="layer">${layer}</span>`);
    expect(html).toContain('<summary>Clues</summary>');
    expect(html).toContain('Verdict: Good.</strong> Valid certificate, 48 days left');
    expect(html).toContain('DMARC p=reject: spoofed email gets stopped');
  });
});

describe('hostile page data renders inert', () => {
  const evil = '<script>alert(1)</script>';
  const report: Report = {
    ...base,
    url: 'https://evil.example/',
    sections: {
      A: {
        status: 'ok',
        data: [
          {
            slug: 'evil',
            name: '<img src=x onerror=alert(1)>',
            categories: ['<b>CMS</b>'],
            version: evil,
            confidence: 50,
            website: 'javascript:alert(2)',
            evidence: [`html: "${evil}"`],
          },
        ],
      },
      B: { status: 'unavailable', reason: evil },
      // A future section shape, shown by the generic view.
      I: {
        status: 'ok',
        data: {
          title: evil,
          canonical: 'javascript:alert(3)',
          h1: ['JaVaScRiPt:alert(4)', ' javascript:alert(5)', 'data:text/html,<script>x</script>'],
          openGraph: { 'og:url': 'https://ok.example/page?a=1&b="2"' },
        },
      },
    },
  };
  const html = render(<ReportView report={report} history={[]} />);

  test('no markup from the page survives: everything is escaped text', () => {
    expect(html).not.toMatch(/<script|<img|<b>/i);
    expect(html).toContain(esc(evil));
    expect(html).toContain(esc('<img src=x onerror=alert(1)>'));
    expect(html).toContain(`Unavailable: ${esc(evil)}`);
  });

  test('links render only for http(s); javascript: and data: stay plain text', () => {
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([esc('https://ok.example/page?a=1&b=%222%22')]);
    expect(html).toContain('javascript:alert(3)'); // shown, but not as a link
  });
});

test('detectionsOf decides indexing: only a report with detected technologies', () => {
  const withA = (A: Report['sections']['A']): Report => ({ ...base, url: 'x', sections: { A } });
  expect(detectionsOf(null)).toEqual([]); // no scan yet
  expect(detectionsOf(withA({ status: 'unavailable', reason: 'x' }))).toEqual([]); // failed
  expect(detectionsOf(withA({ status: 'ok', data: [] }))).toEqual([]); // empty
  expect(detectionsOf(withA({ status: 'ok', data: [{ name: 'X' }] }))).toHaveLength(1);
});

test('toCsv flattens every section and defuses spreadsheet formulas', () => {
  const csv = toCsv({
    ...base,
    url: 'https://example.com/',
    sections: {
      I: {
        status: 'ok',
        data: { title: '=HYPERLINK("http://evil")', h1: ['@SUM(1)', 'say "hi"'] },
      },
      B: { status: 'unavailable', reason: '+1' },
    },
  });
  const lines = csv.trimEnd().split('\r\n');
  expect(lines[0]).toBe('"section","field","value"');
  expect(lines).toContain('"report","url","https://example.com/"');
  expect(lines).toContain('"I","data.title","\'=HYPERLINK(""http://evil"")"');
  expect(lines).toContain('"I","data.h1.0","\'@SUM(1)"');
  expect(lines).toContain('"I","data.h1.1","say ""hi"""');
  expect(lines).toContain('"B","reason","\'+1"');
});
