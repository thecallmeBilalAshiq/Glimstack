// Scan API route tests (GS-21) against real Postgres (see compose.yaml); skipped when DATABASE_URL is unset.
// Turnstile is a stubbed global fetch, so nothing touches the network (D-030).
import { createHash } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { GET } from '../app/api/scans/[id]/route.ts';
import { POST } from '../app/api/scans/route.ts';
import { clientIp } from '../lib/scans.ts';
import { hostOf } from '../lib/site.ts';
import { SITEVERIFY } from '../lib/turnstile.ts';

const adminUrl = process.env.DATABASE_URL;
const IP = '203.0.113.7';
const ipHash = () => createHash('sha256').update(`test-salt${IP}`).digest('hex');

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/scans', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `${IP}, 10.0.0.1` },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const get = (id: string) =>
  GET(new Request(`http://localhost/api/scans/${id}`), { params: Promise.resolve({ id }) });

test('clientIp takes the first x-forwarded-for entry, then x-real-ip', () => {
  expect(
    clientIp(new Headers({ 'x-forwarded-for': ' 1.2.3.4 , 5.6.7.8', 'x-real-ip': '9.9.9.9' })),
  ).toBe('1.2.3.4');
  expect(clientIp(new Headers({ 'x-real-ip': '9.9.9.9' }))).toBe('9.9.9.9');
  expect(clientIp(new Headers())).toBe('unknown');
});

test('clientIp: one daily-limit bucket per IPv6 /64, since one visitor can rotate through a whole /64', () => {
  const ip = (v: string) => clientIp(new Headers({ 'x-forwarded-for': v }));
  expect(ip('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
  expect(ip('2001:0DB8:1:2:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64');
  expect(ip('2001:db8::7')).toBe('2001:db8:0:0::/64');
  expect(ip('2001:db8:1:3::1')).not.toBe(ip('2001:db8:1:2::1')); // the next /64 is someone else
  expect(ip('::ffff:198.51.100.4')).toBe('::ffff:198.51.100.4'); // IPv4-mapped: one address
  expect(ip('198.51.100.4')).toBe('198.51.100.4');
});

test('hostOf: page segments arrive percent-encoded; ports, IDN, case and trailing dots normalize', () => {
  expect(hostOf('example.com%3A443')).toBe('example.com'); // was a 404 on /site/example.com:443
  expect(hostOf('b%C3%BCcher.de')).toBe('xn--bcher-kva.de');
  expect(hostOf('EXAMPLE.com.')).toBe('example.com');
  expect(hostOf('example.com%3A8080')).toBeNull(); // only 80 and 443 are scanned
  expect(hostOf('%E0%A4%A')).toBeNull(); // malformed escape
  expect(hostOf('localhost')).toBeNull();
});

describe.skipIf(!adminUrl)('scan API (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  const turnstile = vi.fn<typeof fetch>();

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    vi.stubEnv('DATABASE_URL', db.url); // lib/db.ts opens its pool on first use, after this
    vi.stubEnv('IP_HASH_SALT', 'test-salt');
    vi.stubEnv('TURNSTILE_SECRET_KEY', '1x0000000000000000000000000000000AA');
    vi.stubGlobal('fetch', turnstile);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await sql?.end();
    await db?.drop();
  });
  beforeEach(async () => {
    await sql`truncate scans, domain_technologies, domains restart identity cascade`;
    turnstile.mockReset();
    turnstile.mockImplementation(async () => Response.json({ success: true })); // a body reads once, so a fresh one per call
  });
  const domainId = async (hostname = 'example.com') => {
    const [d] = await sql`insert into domains (hostname) values (${hostname}) returning id`;
    return d?.id as string;
  };

  test('invalid URL → 400 with the url-safety code, before Turnstile', async () => {
    for (const [url, code] of [
      ['not a url at all', 'invalid_url'],
      ['http://localhost', 'blocked_host'],
      ['ftp://example.com', 'unsupported_scheme'],
      [123, 'invalid_url'],
    ] as const) {
      const res = await post({ url, token: 't' });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: { code, message: expect.any(String) } });
    }
    expect((await post('{not json')).status).toBe(400);
    expect(turnstile).not.toHaveBeenCalled();
  });

  test('failed Turnstile → 403: rejected token, missing token, network error', async () => {
    turnstile.mockResolvedValueOnce(Response.json({ success: false }));
    const res = await post({ url: 'example.com', token: 'bad' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: 'turnstile_failed', message: expect.any(String) },
    });
    const [url, init] = turnstile.mock.calls[0] ?? [];
    expect(url).toBe(SITEVERIFY);
    expect(String(init?.body)).toContain('response=bad');

    expect((await post({ url: 'example.com' })).status).toBe(403);
    expect(turnstile).toHaveBeenCalledTimes(1); // no token: Cloudflare isn't asked

    turnstile.mockRejectedValueOnce(new Error('offline'));
    expect((await post({ url: 'example.com', token: 't' })).status).toBe(403);
    expect(await sql`select 1 from scans`).toHaveLength(0);
  });

  test('successful enqueue: 202 { domain, scanId }, domain upserted, salted IP hash stored', async () => {
    const res = await post({ url: 'HTTPS://Example.COM/some/path', token: 't' });
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body).toEqual({ domain: 'example.com', scanId: expect.any(String) });
    const [row] =
      await sql`select d.hostname, s.status, s.ip_hash from scans s join domains d on d.id = s.domain_id
                              where s.id = ${body.scanId}`;
    expect(row).toEqual({ hostname: 'example.com', status: 'queued', ip_hash: ipHash() });

    // A second request while that scan is queued shares it instead of queueing another.
    const again = await post({ url: 'example.com', token: 't' });
    expect(await again.json()).toEqual(body);
    expect(await sql`select 1 from scans`).toHaveLength(1);
  });

  test('a server misconfiguration → 500 in the error shape, with no details leaked', async () => {
    vi.stubEnv('IP_HASH_SALT', '');
    const res = await post({ url: 'example.com', token: 't' });
    vi.stubEnv('IP_HASH_SALT', 'test-salt');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { code: 'internal', message: expect.any(String) } });
  });

  test('cache hit: a finished scan under 24 h old returns its report; an older one is rescanned', async () => {
    const id = await domainId();
    const report = { reportVersion: 1, url: 'https://example.com/', sections: {} };
    await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
              values (${id}, 'x', 'done', ${sql.json(report)}, now() - interval '23 hours')`;
    const res = await post({ url: 'example.com', token: 't' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ domain: 'example.com', report });

    await sql`update scans set finished_at = now() - interval '25 hours'`;
    expect((await post({ url: 'example.com', token: 't' })).status).toBe(202);
  });

  test('over the limit → 429 with Retry-After until the oldest scan ages out', async () => {
    const id = await domainId('other.example');
    await sql`insert into scans (domain_id, ip_hash, status, created_at)
              select ${id}, ${ipHash()}, 'done', now() - interval '1 hour' from generate_series(1, 19)`;
    await sql`insert into scans (domain_id, ip_hash, status, created_at)
              values (${id}, ${ipHash()}, 'done', now() - interval '30 hours')`; // outside the window
    expect((await post({ url: 'a.example', token: 't' })).status).toBe(202); // the 20th

    const res = await post({ url: 'b.example', token: 't' });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: 'rate_limited' } });
    const retry = Number(res.headers.get('retry-after'));
    expect(retry).toBeGreaterThan(22 * 3600); // the oldest counted scan is 1 h old
    expect(retry).toBeLessThanOrEqual(23 * 3600);

    // A cached report is still free over the limit: it costs nothing.
    await sql`update scans set finished_at = now() where ip_hash = ${ipHash()}`;
    expect((await post({ url: 'other.example', token: 't' })).status).toBe(200);
  });

  test('GET: queue position, running, done with report, unknown and malformed ids → 404', async () => {
    const id = await domainId();
    const [a, b, run, done] = await sql`
      insert into scans (domain_id, ip_hash, status, created_at, report) values
        (${id}, 'x', 'queued', now() - interval '2 minutes', null),
        (${id}, 'x', 'queued', now() - interval '1 minute', null),
        (${id}, 'x', 'running', now(), null),
        (${id}, 'x', 'done', now(), ${sql.json({ reportVersion: 1 })})
      returning id`;
    expect(await (await get(a?.id)).json()).toEqual({ status: 'queued', queuePosition: 1 });
    const res = await get(b?.id);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'queued', queuePosition: 2 });
    expect(await (await get(run?.id)).json()).toEqual({ status: 'running' });
    expect(await (await get(done?.id)).json()).toEqual({
      status: 'done',
      report: { reportVersion: 1 },
    });

    for (const bad of ['00000000-0000-0000-0000-000000000000', 'nope', "1' or '1'='1"]) {
      const r = await get(bad);
      expect(r.status).toBe(404);
      expect(await r.json()).toMatchObject({ error: { code: 'not_found' } });
    }
  });
});
