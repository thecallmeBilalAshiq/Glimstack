// Owner verification by DNS TXT (GS-31) against real Postgres; DNS and Turnstile are fakes, so nothing
// touches the network (D-030). Skipped when DATABASE_URL is unset.
import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import type { Report, Security } from '@glimstack/engine';
import postgres from 'postgres';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { POST } from '../app/api/verify/route.ts';
import { OwnerNote } from '../app/site/[domain]/owner.tsx';
import { ReportView } from '../app/site/[domain]/report.tsx';
import { ownerState, PREFIX, systemTxt, TOKEN_LIMIT, type Txt } from '../lib/owner.ts';
import { getScan, loadSite } from '../lib/scans.ts';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const secret = `sk_${'live'}_${'9'.repeat(20)}wxyz`; // built at runtime: no token-shaped string in the repo
const security: Security = {
  findings: [
    {
      check: 'secret',
      severity: 'critical',
      title: 'Stripe secret key',
      masked: 'sk_live_••••wxyz',
      hash: sha256(secret),
      details: ['https://example.com/app.js'],
    },
    { check: 'sri', severity: 'low', title: 'Third-party scripts without integrity checks (SRI)' },
  ],
  libraries: { status: 'ok', checked: 0 },
  contacts: ['mailto:security@example.com', 'https://example.com/disclose', 'javascript:alert(1)'],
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
const html = (r: Report, owner = false) =>
  renderToString(
    <>
      <OwnerNote hostname="example.com" owner={owner} report={r} />
      <ReportView report={r} history={[]} />
    </>,
  ).replaceAll('<!-- -->', '');

test('systemTxt: "no record" is empty; a resolver that gives no answer falls back to public ones', async () => {
  const spy = vi.spyOn(Resolver.prototype, 'resolveTxt');
  spy.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ENODATA' }));
  expect(await systemTxt('example.com')).toEqual([]);
  spy.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ETIMEOUT' }));
  spy.mockResolvedValueOnce([['glimstack-verify=', 'abc']]);
  expect(await systemTxt('example.com')).toEqual([['glimstack-verify=', 'abc']]);
  expect(spy).toHaveBeenCalledTimes(3);
  spy.mockRestore();
});

const adminUrl = process.env.DATABASE_URL;
describe.skipIf(!adminUrl)('owner verification (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  const turnstile = vi.fn<typeof fetch>();
  let ip = 0;

  /** POST /api/verify from a fresh IP each time unless one is given. */
  const issue = (domain: unknown, from = `203.0.113.${++ip}`) =>
    POST(
      new Request('http://localhost/api/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': from },
        body: JSON.stringify({ domain, token: 'turnstile-token' }),
      }),
    );
  const tokenOf = async (res: Response) =>
    ((await res.json()) as { record: string }).record.slice(PREFIX.length);
  /** A fake DNS zone: `records[name]` are the TXT records live right now. */
  const zone: Record<string, string[][]> = {};
  const txt: Txt = async (name) => zone[name] ?? [];

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    vi.stubEnv('DATABASE_URL', db.url);
    vi.stubEnv('IP_HASH_SALT', 'test-salt');
    vi.stubEnv('TURNSTILE_SECRET_KEY', '1x0000000000000000000000000000000AA');
    vi.stubGlobal('fetch', turnstile);
    for (const h of ['example.com', 'other.com']) {
      const [d] = await sql`insert into domains (hostname) values (${h}) returning id`;
      await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
        values (${d?.id}, 'x', 'done', ${sql.json(report as never)}, now())`;
    }
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await sql?.end();
    await db?.drop();
  });
  beforeEach(() => {
    for (const k of Object.keys(zone)) delete zone[k];
    turnstile.mockReset();
    turnstile.mockImplementation(async () => Response.json({ success: true }));
  });

  test('a token is shown once, set as a scoped httpOnly cookie, and stored only as a hash', async () => {
    const res = await issue('https://Example.com/path');
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    const token = await tokenOf(res);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie).toBe(
      `glimstack_owner=${token}; Path=/site/example.com; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict`,
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    const rows = await sql`select * from domain_verifications`;
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows.map((r) => r.token_hash)).toContain(sha256(token));
  });

  test('bad domain, failed bot check and unscanned domain are refused without a token', async () => {
    expect((await issue('localhost')).status).toBe(400);
    expect((await issue(42)).status).toBe(400);
    turnstile.mockImplementation(async () => Response.json({ success: false }));
    expect((await issue('example.com')).status).toBe(403);
    turnstile.mockImplementation(async () => Response.json({ success: true }));
    const unscanned = await issue('never-scanned.com');
    expect(unscanned.status).toBe(404);
    expect(unscanned.headers.get('set-cookie')).toBeNull();
  });

  test(`rate limit: ${TOKEN_LIMIT} tokens per IP per day, then 429 with Retry-After`, async () => {
    for (let i = 0; i < TOKEN_LIMIT; i++)
      expect((await issue('example.com', '198.51.100.1')).status).toBe(200);
    const res = await issue('example.com', '198.51.100.1');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(80_000);
    expect((await issue('example.com', '198.51.100.2')).status).toBe(200);
  });

  test('verified only while the exact TXT record is live; removing it locks again', async () => {
    const token = await tokenOf(await issue('example.com'));
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('pending'); // no record
    zone['example.com'] = [['v=spf1 -all'], [`${PREFIX}not-${token}`]];
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('pending'); // wrong record
    zone['example.com'] = [['v=spf1 -all'], [PREFIX.slice(0, 9), PREFIX.slice(9) + token]]; // chunked
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('verified');
    const [row] =
      await sql`select verified_at from domain_verifications where token_hash = ${sha256(token)}`;
    expect(row?.verified_at).toBeInstanceOf(Date);
    delete zone['example.com'];
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('pending');
    const failing: Txt = async () => {
      throw Object.assign(new Error('x'), { code: 'ESERVFAIL' });
    };
    expect(await ownerState(sql, 'example.com', token, failing)).toBe('pending'); // fails closed
  });

  test('tampered, foreign-domain, missing and expired tokens get nothing', async () => {
    const token = await tokenOf(await issue('example.com'));
    const tampered = (token[0] === 'A' ? 'B' : 'A') + token.slice(1);
    zone['example.com'] = [[PREFIX + token], [PREFIX + tampered]];
    zone['other.com'] = [[PREFIX + token]];
    expect(await ownerState(sql, 'example.com', tampered, txt)).toBe('none');
    expect(await ownerState(sql, 'other.com', token, txt)).toBe('none');
    expect(await ownerState(sql, 'example.com', undefined, txt)).toBe('none');
    expect(await ownerState(sql, 'example.com', `${token}; x=1`, txt)).toBe('none');

    // An unverified token older than 24 h is dead even if the record appears later.
    await sql`update domain_verifications set created_at = now() - interval '25 hours'
               where token_hash = ${sha256(token)}`;
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('none');
    // A verified one lives as long as its record.
    await sql`update domain_verifications set verified_at = now() - interval '20 days'
               where token_hash = ${sha256(token)}`;
    expect(await ownerState(sql, 'example.com', token, txt)).toBe('verified');
  });

  test('critical details appear in HTML only for the verified owner; the API never has them', async () => {
    const token = await tokenOf(await issue('example.com'));
    const pageFor = async (cookie: string | undefined) => {
      const owner = (await ownerState(sql, 'example.com', cookie, txt)) === 'verified';
      const site = await loadSite(sql, 'example.com', owner);
      return html(site.report as Report, owner);
    };

    for (const out of [await pageFor(undefined), await pageFor(token)]) {
      // Before the record exists, the token holder is no different from anyone else.
      expect(out).not.toContain('sk_live_');
      expect(out).not.toContain('Stripe secret key');
      expect(out).toContain('1 critical issue found.');
      expect(out).toContain('<a href="/site/example.com/verify">Verify it by DNS</a>');
      // security.txt contacts: mailto as text, https as a link, never a javascript: link.
      expect(out).toContain('mailto:security@example.com');
      expect(out).not.toContain('href="mailto:');
      expect(out).toContain('<a href="https://example.com/disclose"');
      expect(out).not.toContain('href="javascript:');
    }

    zone['example.com'] = [[PREFIX + token]];
    const owner = await pageFor(token);
    expect(owner).toContain('<code>sk_live_••••wxyz</code>');
    expect(owner).toContain('You verified that you own this site');
    expect(owner).not.toContain(secret);
    expect(owner).not.toContain('security.txt'); // contacts are for everyone else
    expect(await pageFor('A'.repeat(43))).not.toContain('sk_live_');

    const [scan] = await sql`select id from scans limit 1`;
    expect(JSON.stringify(await getScan(sql, String(scan?.id)))).not.toContain('sk_live_');

    delete zone['example.com'];
    expect(await pageFor(token)).not.toContain('sk_live_');
  });
});
