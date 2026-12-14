// Stack history against real Postgres; skipped when DATABASE_URL is unset.
import type { Detection, Report, Section } from '@glimstack/engine';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { claim } from '../src/queue.ts';
import { saveScan } from '../src/save.ts';

const adminUrl = process.env.DATABASE_URL;
const tech = (slug: string, version?: string): Detection =>
  ({
    slug,
    name: slug,
    categories: [],
    confidence: 100,
    evidence: ['x'],
    ...(version ? { version } : {}),
  }) as Detection;
const report = (a: Section): Report => ({
  reportVersion: 1,
  url: 'https://example.com/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'x',
  startedAt: '',
  finishedAt: '',
  sections: { A: a },
});

describe.skipIf(!adminUrl)('saveScan: stack history (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  let domainId: string;

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });
  beforeEach(async () => {
    await sql`truncate scans, domain_technologies, domains restart identity cascade`;
    domainId = String(
      (await sql`insert into domains (hostname) values ('example.com') returning id`)[0]?.id,
    );
  });

  /** Queues, claims and saves one scan; returns the stack afterwards. */
  const scan = async (a: Section) => {
    await sql`insert into scans (domain_id, ip_hash) values (${domainId}, 'h')`;
    const job = await claim(sql);
    if (!job) throw new Error('nothing claimed');
    await saveScan(sql, job, report(a));
    return sql`select technology, version, removed_at is not null as removed, first_seen, last_seen
               from domain_technologies order by technology`;
  };

  test('add, keep and remove across rescans', async () => {
    const first = await scan({ status: 'ok', data: [tech('react', '18.3.1'), tech('nginx')] });
    expect(first.map((r) => [r.technology, r.version, r.removed])).toEqual([
      ['nginx', null, false],
      ['react', '18.3.1', false],
    ]);
    const second = await scan({ status: 'ok', data: [tech('react'), tech('vercel')] });
    expect(second.map((r) => [r.technology, r.version, r.removed])).toEqual([
      ['nginx', null, true], // gone → removed_at set
      ['react', '18.3.1', false], // kept; a missed version keeps the last one seen
      ['vercel', null, false], // new
    ]);
    const react2 = second.find((r) => r.technology === 'react');
    const react1 = first.find((r) => r.technology === 'react');
    expect(react2?.first_seen).toEqual(react1?.first_seen);
    expect(react2?.last_seen.getTime()).toBeGreaterThanOrEqual(react1?.last_seen.getTime());
    const third = await scan({
      status: 'ok',
      data: [tech('nginx'), tech('react'), tech('vercel')],
    });
    expect(third.find((r) => r.technology === 'nginx')?.removed).toBe(false); // came back → cleared
  });

  test('a blocked or unavailable page leaves the stack unchanged, but the scan is still saved', async () => {
    const before = await scan({ status: 'ok', data: [tech('react')] });
    const blocked = await scan({ status: 'blocked', reason: 'bot challenge' });
    expect(blocked).toEqual(before);
    expect(await scan({ status: 'unavailable', reason: 'timed out' })).toEqual(before);
    const done = await sql`select count(*)::int as n from scans where status = 'done'`;
    expect(done[0]?.n).toBe(3);
  });

  test('an empty ok result removes everything; a requeued scan writes nothing', async () => {
    await scan({ status: 'ok', data: [tech('react')] });
    expect((await scan({ status: 'ok', data: [] }))[0]?.removed).toBe(true);

    await sql`insert into scans (domain_id, ip_hash) values (${domainId}, 'h')`;
    const job = await claim(sql);
    if (!job) throw new Error('nothing claimed');
    await sql`update scans set status = 'queued' where id = ${job.id}`; // the reaper took it back
    await saveScan(sql, job, report({ status: 'ok', data: [tech('php')] }));
    const rows = await sql`select technology from domain_technologies where removed_at is null`;
    expect(rows).toEqual([]);
    expect((await sql`select status from scans where id = ${job.id}`)[0]?.status).toBe('queued');
  });

  test('a stalled attempt that finishes after its retry was claimed writes nothing', async () => {
    await sql`insert into scans (domain_id, ip_hash) values (${domainId}, 'h')`;
    const stale = await claim(sql);
    await sql`update scans set status = 'queued'`; // the reaper took it back...
    const retry = await claim(sql); // ...and another slot is running it now
    if (!stale || !retry) throw new Error('nothing claimed');
    await saveScan(sql, stale, report({ status: 'ok', data: [tech('php')] }));
    expect(await sql`select technology from domain_technologies`).toEqual([]);
    expect((await sql`select status from scans`)[0]?.status).toBe('running');
  });
});
