// Demo pre-scan (GS-35) against a real Postgres, with this test playing the scanner.
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { prescan } from '../demo-prescan.ts';
import { freshDb } from '../lib/test-db.ts';

const adminUrl = process.env.DATABASE_URL;
const report = {
  reportVersion: 1,
  url: 'https://x/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 't',
  startedAt: '',
  finishedAt: '',
  sections: { A: { status: 'ok', data: [] } }, // freshness 100 → A
};

describe.skipIf(!adminUrl)('demo pre-scan (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    const [d] = await sql`insert into domains (hostname) values ('fresh.example') returning id`;
    await sql`insert into scans (domain_id, ip_hash, status, report, finished_at)
              values (${d?.id}, 'x', 'done', ${sql.json(report as never)}, now())`;
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });

  test('queues only what lacks a fresh report and waits for the scanner', async () => {
    const log: string[] = [];
    // The "scanner": finishes one queued scan and fails the other, a moment later.
    const scanner = (async () => {
      await new Promise((r) => setTimeout(r, 100));
      await sql`update scans set status = 'done', report = ${sql.json(report as never)}, finished_at = now()
                 where id = (select s.id from scans s join domains d on d.id = s.domain_id where d.hostname = 'new.example')`;
      await sql`update scans set status = 'failed', finished_at = now()
                 where id = (select s.id from scans s join domains d on d.id = s.domain_id where d.hostname = 'broken.example')`;
    })();
    const results = await prescan(sql, ['fresh.example', 'new.example', 'broken.example'], {
      pollMs: 20,
      log: (l) => log.push(l),
    });
    await scanner;
    expect(log).toEqual([
      'fresh.example: already done',
      'new.example: queued',
      'broken.example: queued',
    ]);
    expect(results).toEqual([
      { host: 'fresh.example', status: 'done', letter: 'A' },
      { host: 'new.example', status: 'done', letter: 'A' },
      { host: 'broken.example', status: 'failed', letter: null },
    ]);
    const [n] = await sql`select count(*)::int as n from scans`;
    expect(n?.n).toBe(3); // the fresh site was not scanned again
  });

  test('gives up at the deadline and reports what is still queued', async () => {
    const results = await prescan(sql, ['slow.example'], {
      timeoutMs: 50,
      pollMs: 10,
      log: () => {},
    });
    expect(results).toEqual([{ host: 'slow.example', status: 'queued', letter: null }]);
  });
});
