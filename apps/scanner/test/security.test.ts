// Section R end to end (GS-29, GS-30) with recorded OSV.dev answers and no network (D-030).
// Planted keys are built at runtime, so no token-shaped string sits in the repo.
import { readFileSync } from 'node:fs';
import {
  type Detection,
  detect,
  gradeReport,
  type Report,
  type Security,
  type Signals,
  scoreVibe,
} from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { buildSecurityHeaders } from '@glimstack/engine/sections';
import type { SafeFetchResponse } from '@glimstack/url-safety';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { clearOsvCache, type Fetcher, vulnerableLibraries } from '../src/osv.ts';
import { claim } from '../src/queue.ts';
import type { Collector, Sections } from '../src/runner.ts';
import { securityCheck } from '../src/security.ts';
import { runScan } from '../src/worker.ts';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const jwtPart = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const KEYS = {
  serviceRole: `eyJhbGciOiJIUzI1NiJ9.${jwtPart({ iss: 'supabase', role: 'service_role' })}.${'s'.repeat(20)}`,
  stripe: `sk_${'live'}_${'9'.repeat(24)}wxyz`,
  aws: `AKIA${'Z'.repeat(16)}`,
  anon: `eyJhbGciOiJIUzI1NiJ9.${jwtPart({ iss: 'supabase', role: 'anon' })}.${'a'.repeat(20)}`,
};

const res = (url: string, body: string, status = 200): SafeFetchResponse => ({
  url,
  status,
  headers: {},
  body: new TextEncoder().encode(body),
  redirects: [],
});

/** The planted test site: answers like the real files would; OSV.dev from recorded answers. */
const site =
  (osv: 'ok' | 'down' | 'error' = 'ok', calls: string[] = []): Fetcher =>
  async (url) => {
    calls.push(url);
    if (url.startsWith('https://api.osv.dev/')) {
      if (osv === 'down') throw new Error('Could not fetch api.osv.dev.');
      if (osv === 'error') return res(url, 'oops', 503);
      return res(
        url,
        fixture(
          url.endsWith('querybatch') ? 'osv-querybatch.json' : 'osv-query-jquery-1.12.4.json',
        ),
      );
    }
    if (url === 'https://example.com/static/app.js')
      return res(url, `const k="${KEYS.stripe}",a="${KEYS.aws}";\n//# sourceMappingURL=app.js.map`);
    if (url === 'https://example.com/static/app.js.map') return res(url, '{"version":3}');
    if (url === 'http://example.com/') return res(url, '<html>no redirect</html>');
    return res(url, 'not found', 404);
  };

const headers = {
  server: 'Apache/2.4.29 (Ubuntu)',
  'x-powered-by': 'PHP/7.2.1',
  'set-cookie': 'PHPSESSID=abc; path=/',
};
const signals: Signals = {
  url: 'https://example.com/',
  headers,
  html: `<html><head><script src="https://code.jquery.com/jquery-1.12.4.min.js"></script>
    <script src="/static/app.js"></script></head><body><img src="http://example.com/a.png"></body></html>`,
  scripts: [`window.SB="${KEYS.serviceRole}";window.ANON="${KEYS.anon}"`],
  scriptSrc: ['https://code.jquery.com/jquery-1.12.4.min.js', 'https://example.com/static/app.js'],
};
const sections = (): Sections => ({
  A: { status: 'ok', data: detect(signals, defaultDb()) },
  D: { status: 'ok', data: { txt: ['google-site-verification=x'] } },
  E: { status: 'ok', data: { spf: null, dmarc: { record: 'v=DMARC1; p=none', policy: 'none' } } },
  G: { status: 'ok', data: { daysLeft: 6 } },
  H: { status: 'ok', data: buildSecurityHeaders(headers) },
});

beforeEach(clearOsvCache);

describe('security check on a planted test page', () => {
  test('finds every issue: keys, old jQuery, headers, cookies, mixed content, maps, SRI, leaks', async () => {
    const r = await securityCheck(site())('https://example.com/', signals, sections());
    if (r.status !== 'ok') throw new Error(r.reason);
    const data = r.data as Security;
    expect(new Set(data.findings.map((f) => f.check))).toEqual(
      new Set([
        'secret',
        'vulnerable-library',
        'header',
        'cookie',
        'mixed-content',
        'https-redirect',
        'certificate',
        'email-spoofing',
        'source-map',
        'sri',
        'version-leak',
      ]),
    );
    const secrets = data.findings.filter((f) => f.check === 'secret');
    expect(secrets.map((f) => [f.title.split(' (')[0], f.severity, f.details])).toEqual([
      ['Supabase service_role key', 'critical', ['inline script']],
      ['Stripe secret key', 'critical', ['https://example.com/static/app.js']],
      ['AWS access key', 'critical', ['https://example.com/static/app.js']],
      ['Supabase anon key', 'info', ['inline script']],
    ]);
    const vulns = data.findings.filter((f) => f.check === 'vulnerable-library');
    expect(vulns).toHaveLength(4);
    expect(vulns[0]?.title).toMatch(/^jQuery 1\.12\.4: /);
    expect(vulns.every((v) => v.severity === 'medium')).toBe(true); // GitHub rates all four MODERATE
    expect(vulns.map((v) => v.details?.[0])).toContain(
      'https://osv.dev/vulnerability/GHSA-rmxg-73gg-4p98',
    );
    expect(data.libraries).toEqual({ status: 'ok', checked: 1 });
    expect(data.findings[0]?.severity).toBe('critical');
    for (const raw of Object.values(KEYS)) expect(JSON.stringify(r)).not.toContain(raw);
  });

  test('only same-site JS is fetched, and a blocked page passes its status on', async () => {
    const calls: string[] = [];
    await securityCheck(site('ok', calls))('https://example.com/', signals, sections());
    expect(calls.filter((u) => u.endsWith('.js'))).toEqual(['https://example.com/static/app.js']);
    const blocked = { status: 'blocked', reason: 'bot challenge' } as const;
    expect(await securityCheck(site())('https://example.com/', {}, { A: blocked })).toEqual(
      blocked,
    );
  });
});

test('SPF/DMARC that DNS never answered are unknown, not reported missing (GS-36)', async () => {
  const base = sections();
  const e = (base.E as { status: 'ok'; data: Record<string, unknown> }).data;
  const run = (data: Record<string, unknown>) =>
    securityCheck(site())('https://example.com/', signals, { ...base, E: { status: 'ok', data } });
  const spoof = async (data: Record<string, unknown>) =>
    ((await run(data)) as { data: Security }).data.findings.find(
      (f) => f.check === 'email-spoofing',
    )?.details;
  expect(await spoof({ ...e, spf: null, unknown: ['SPF'] })).toEqual(['DMARC policy is p=none']);
  expect(await spoof({ ...e, spf: null, unknown: [] })).toContain('No SPF record');
  expect(
    await spoof({ ...e, spf: { record: 'v=spf1 -all' }, dmarc: null, unknown: ['DMARC'] }),
  ).toBeUndefined();
});

describe('vulnerable libraries (OSV.dev)', () => {
  const d = (slug: string, version?: string) =>
    ({ slug, name: slug, version, categories: [], confidence: 100, evidence: [] }) as Detection;
  const libs = [d('jquery', '1.12.4'), d('react', '18.3.1'), d('nginx', '1.25'), d('lodash')];

  test('one batch, a full query only for libraries with vulnerabilities, cached per version', async () => {
    const calls: string[] = [];
    const out = await vulnerableLibraries(libs, site('ok', calls));
    expect(out.checked).toBe(2); // nginx isn't an npm package; lodash has no version
    expect(out.findings).toHaveLength(4);
    expect(calls).toEqual(['https://api.osv.dev/v1/querybatch', 'https://api.osv.dev/v1/query']);
    const again = await vulnerableLibraries(libs, site('down'));
    expect(again.findings).toHaveLength(4); // from the cache: OSV isn't asked again
  });

  test('an OSV outage marks the library check unavailable; other findings stay', async () => {
    for (const mode of ['down', 'error'] as const) {
      clearOsvCache();
      const r = await securityCheck(site(mode))('https://example.com/', signals, sections());
      const data = (r as { data: Security }).data;
      expect(data.libraries.status).toBe('unavailable');
      expect(data.findings.some((f) => f.check === 'secret')).toBe(true);
      expect(data.findings.some((f) => f.check === 'vulnerable-library')).toBe(false);
    }
  });
});

const adminUrl = process.env.DATABASE_URL;
describe.skipIf(!adminUrl)('no raw secret reaches the database (real Postgres)', () => {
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

  test('runScan stores masked values and hashes only', async () => {
    const page: Collector = {
      sections: ['A'],
      timeoutMs: 5_000,
      run: async () => ({ sections: {}, signals }),
    };
    await sql`with d as (insert into domains (hostname) values ('example.com') returning id)
              insert into scans (domain_id, ip_hash) select id, 'h' from d`;
    const job = await claim(sql);
    if (!job) throw new Error('nothing claimed');
    await runScan(sql, job, [page], securityCheck(site()));
    const [row] = await sql<{ status: string; report: string }[]>`
      select status, report::text as report from scans`;
    expect(row?.status).toBe('done');
    expect(row?.report).toContain('sk_live_••••wxyz');
    expect(row?.report).toMatch(/"hash": ?"[0-9a-f]{64}"/);
    for (const raw of Object.values(KEYS)) expect(row?.report).not.toContain(raw);
    // The overall grade (GS-33) is stored with the report, computed from its sections.
    const { grade, ...rest } = JSON.parse(row?.report ?? '{}') as Report;
    expect(grade?.subScores.find((s) => s.id === 'security')?.reasons[0]).toMatch(/critical/);
    expect(grade).toEqual(gradeReport(rest));
    // The vibe score (GS-28) is stored as section Q, scored from the same signals and detections.
    const a = rest.sections.A;
    expect(rest.sections.Q).toEqual({
      status: 'ok',
      data: scoreVibe(signals, a?.status === 'ok' ? (a.data as Detection[]) : []),
    });
    // Nothing else in the database holds them either.
    const dump = await sql`select (select json_agg(t)::text from scans t) as s,
                                  (select json_agg(t)::text from domain_technologies t) as t`;
    for (const raw of Object.values(KEYS)) expect(JSON.stringify(dump)).not.toContain(raw);
  });
});

describe.skipIf(!process.env.LIVE)('OSV.dev live smoke (LIVE=1)', () => {
  test('jQuery 1.12.4 has known vulnerabilities, rated by the advisory', async () => {
    clearOsvCache();
    const jq = { slug: 'jquery', name: 'jQuery', version: '1.12.4' } as Detection;
    const out = await vulnerableLibraries([jq]);
    expect(out.findings.length).toBeGreaterThan(0);
    expect(out.findings.every((f) => f.severity !== 'info')).toBe(true);
  }, 20_000);
});
