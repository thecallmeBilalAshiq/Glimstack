// Against real Postgres; skipped when DATABASE_URL is unset.
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { pruneScans } from '../src/retention.ts';

const adminUrl = process.env.DATABASE_URL;

describe.skipIf(!adminUrl)('pruneScans (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });

  test('keeps the newest finished scans per domain, recent ones, and unfinished ones', async () => {
    const [a, b] =
      await sql`insert into domains (hostname) values ('a.test'), ('b.test') returning id`;
    // a.test: 4 old done scans (day 2..5 ago), 1 old failed, 1 recent done, 1 old queued.
    await sql`insert into scans (domain_id, ip_hash, status, created_at, finished_at)
      select ${a?.id}, 'old' || d, 'done', now() - d * interval '1 day', now() - d * interval '1 day' from generate_series(2, 5) d`;
    await sql`insert into scans (domain_id, ip_hash, status, created_at, finished_at) values
      (${a?.id}, 'failed', 'failed', now() - interval '6 days', now() - interval '6 days'),
      (${a?.id}, 'recent', 'done', now() - interval '1 hour', now() - interval '1 hour'),
      (${a?.id}, 'queued', 'queued', now() - interval '9 days', null),
      (${b?.id}, 'other', 'done', now() - interval '9 days', now() - interval '9 days')`;
    expect(await pruneScans(sql, 2)).toBe(4); // old3, old4, old5, failed
    const left = await sql`select ip_hash from scans order by ip_hash`;
    expect(left.map((r) => r.ip_hash)).toEqual(['old2', 'other', 'queued', 'recent']);
    expect(await pruneScans(sql, 2)).toBe(0);
  });

  test('a scan inside the 24 h window survives even beyond the keep count', async () => {
    await sql`truncate scans, domains restart identity cascade`;
    const [d] = await sql`insert into domains (hostname) values ('c.test') returning id`;
    await sql`insert into scans (domain_id, ip_hash, status, created_at, finished_at)
      select ${d?.id}, 'h' || g, 'done', now() - g * interval '1 minute', now() - g * interval '1 minute' from generate_series(1, 8) g`;
    expect(await pruneScans(sql, 2)).toBe(0);
  });
});
