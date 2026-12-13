// Section R on the report page (GS-29): critical details withheld everywhere a report leaves the
// server, the rest rendered as escaped text with http(s)-only links.
import { type Report, type Security, withholdCritical } from '@glimstack/engine';
import postgres from 'postgres';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { ReportView } from '../app/site/[domain]/report.tsx';
import { findReusable, getScan, loadSite } from '../lib/scans.ts';

const security: Security = {
  findings: [
    {
      check: 'secret',
      severity: 'critical',
      title: 'Stripe secret key',
      masked: 'sk_live_••••wxyz',
      hash: 'a'.repeat(64),
      details: ['https://example.com/app.js'],
    },
    {
      check: 'vulnerable-library',
      severity: 'medium',
      title: 'jQuery 1.12.4: <img src=x onerror=alert(1)>',
      details: ['https://osv.dev/vulnerability/GHSA-rmxg-73gg-4p98', 'javascript:alert(1)'],
    },
    { check: 'sri', severity: 'low', title: 'Third-party scripts without integrity checks (SRI)' },
  ],
  libraries: { status: 'unavailable', reason: 'OSV.dev answered 503' },
};
const report: Report = {
  reportVersion: 1,
  url: 'https://example.com/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '2026-12-13T10:00:00.000Z',
  finishedAt: '2026-12-13T10:00:09.000Z',
  sections: { R: { status: 'ok', data: security } },
};
const html = (r: Report) =>
  renderToString(<ReportView report={r} history={[]} />).replaceAll('<!-- -->', '');

describe('R renderer', () => {
  test('critical issues show only as a count; the rest with severity badges', () => {
    const out = html(withholdCritical(report));
    expect(out).toContain('1 critical, 1 medium, 1 low');
    expect(out).toContain(
      '1 critical issue found. Details are shown only to the site&#x27;s verified owner.',
    );
    expect(out).not.toContain('sk_live_');
    expect(out).not.toContain('Stripe secret key');
    expect(out).toContain('<span class="sev sev-medium">medium</span>');
    expect(out).toContain('Vulnerable-library check unavailable: OSV.dev answered 503');
  });

  test('page-derived text is escaped and only http(s) details become links', () => {
    const out = html(withholdCritical(report));
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(out).toContain('<a href="https://osv.dev/vulnerability/GHSA-rmxg-73gg-4p98"');
    expect(out).not.toContain('href="javascript:');
  });

  test('with the rule flipped, owners see masked values', () => {
    expect(html(withholdCritical(report, true))).toContain('<code>sk_live_••••wxyz</code>');
  });
});

const adminUrl = process.env.DATABASE_URL;
describe.skipIf(!adminUrl)('every report read withholds critical details (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  let id = '';
  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    const [d] = await sql`insert into domains (hostname) values ('example.com') returning id`;
    const [s] = await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
      values (${d?.id}, 'x', 'done', ${sql.json(report as never)}, now()) returning id`;
    id = String(s?.id);
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });

  test('report page, GET /api/scans/:id and the cached POST answer', async () => {
    const reads = [
      (await loadSite(sql, 'example.com')).report,
      (await getScan(sql, id))?.report,
      (await findReusable(sql, 'example.com'))?.report,
    ];
    for (const r of reads) {
      const json = JSON.stringify(r);
      expect(json).toContain('"withheldCritical":1');
      expect(json).not.toContain('sk_live_');
      expect(json).not.toContain('a'.repeat(64));
    }
  });
});
