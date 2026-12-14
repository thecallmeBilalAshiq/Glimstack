// Runs against a real Postgres: `pnpm db:up`, then set DATABASE_URL (see compose.yaml). CI provides
// one. Each run migrates a fresh, throwaway database, so it also proves the migration applies clean.
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migrate } from '../db-migrate.ts';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('database schema (GS-12)', () => {
  const name = `glimstack_test_${randomBytes(4).toString('hex')}`;
  const admin = postgres(url ?? '', { max: 1, onnotice: () => {} });
  const testUrl = new URL(url ?? 'postgres://x/');
  testUrl.pathname = `/${name}`;
  let sql: postgres.Sql;

  beforeAll(async () => {
    await admin.unsafe(`create database ${name}`);
    sql = postgres(testUrl.href, { max: 1 });
  });
  afterAll(async () => {
    await sql?.end();
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.end();
  });

  test('migrations apply to a clean database, and a second run applies nothing', async () => {
    expect(await migrate(testUrl.href)).toEqual(['0001_init.sql', '0002_owner_verification.sql']);
    expect(await migrate(testUrl.href)).toEqual([]);
  });

  test('every public table has RLS on and no policies', async () => {
    const tables = await sql`
      select c.relname as name, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`;
    expect(tables.map((t) => t.name)).toEqual([
      'domain_technologies',
      'domain_verifications',
      'domains',
      'scans',
    ]);
    for (const t of tables) expect(t.rls, t.name).toBe(true);
    expect((await sql`select count(*)::int as n from pg_policies`)[0]?.n).toBe(0);
  });

  test('the §10 indexes exist', async () => {
    const rows = await sql`select indexname from pg_indexes where schemaname = 'public' order by 1`;
    expect(rows.map((r) => r.indexname)).toEqual(
      expect.arrayContaining([
        'domain_technologies_live_idx',
        'domain_verifications_ip_hash_idx',
        'scans_domain_finished_idx',
        'scans_ip_hash_idx',
        'scans_queued_idx',
      ]),
    );
  });

  test('constraints hold: status values, unique hostname, domain foreign key', async () => {
    const [d] = await sql`insert into domains (hostname) values ('example.com') returning id`;
    const [s] =
      await sql`insert into scans (domain_id, ip_hash) values (${d?.id}, 'h') returning status, id`;
    expect(s?.status).toBe('queued');
    expect(s?.id).toMatch(/^[0-9a-f-]{36}$/);
    await expect(
      sql`insert into scans (domain_id, ip_hash, status) values (${d?.id}, 'h', 'bogus')`,
    ).rejects.toThrow(/check/);
    await expect(sql`insert into domains (hostname) values ('example.com')`).rejects.toThrow(
      /unique/,
    );
    await expect(sql`insert into scans (domain_id, ip_hash) values (999999, 'h')`).rejects.toThrow(
      /foreign key/,
    );
  });
});
