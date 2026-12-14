// Against real Postgres (see compose.yaml); skipped when DATABASE_URL is unset.
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import { claim, reap } from '../src/queue.ts';
import type { Collector } from '../src/runner.ts';
import { runScan, startWorker } from '../src/worker.ts';

const adminUrl = process.env.DATABASE_URL;

describe.skipIf(!adminUrl)('queue and worker (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  let domainId: string;

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 10, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end();
    await db?.drop();
  });
  beforeEach(async () => {
    await sql`truncate scans, domain_technologies, domains restart identity cascade`;
    const [d] = await sql`insert into domains (hostname) values ('example.com') returning id`;
    domainId = String(d?.id);
  });
  const enqueue = (n: number) =>
    sql`insert into scans (domain_id, ip_hash) select ${domainId}, 'h' from generate_series(1, ${n})`;

  test('two workers never claim the same job', async () => {
    await enqueue(40);
    // Separate connections, so the claims really race inside Postgres.
    const a = postgres(db.url, { max: 1 });
    const b = postgres(db.url, { max: 1 });
    const drain = async (c: postgres.Sql) => {
      const ids: string[] = [];
      for (let job = await claim(c); job; job = await claim(c)) ids.push(job.id);
      return ids;
    };
    const [x, y] = await Promise.all([drain(a), drain(b)]);
    await Promise.all([a.end(), b.end()]);
    const all = [...x, ...y];
    expect(all).toHaveLength(40);
    expect(new Set(all).size).toBe(40);
    expect(x.length).toBeGreaterThan(0);
    expect(y.length).toBeGreaterThan(0);
  });

  test('claim takes the oldest queued scan and returns its hostname', async () => {
    await sql`insert into scans (domain_id, ip_hash, created_at) values (${domainId}, 'old', now() - interval '1 hour')`;
    await enqueue(1);
    const job = await claim(sql);
    expect(job).toMatchObject({ hostname: 'example.com', attempts: 1 });
    const [row] = await sql`select ip_hash, status from scans where id = ${job?.id ?? ''}`;
    expect(row).toEqual({ ip_hash: 'old', status: 'running' });
    expect(await claim(sql)).not.toBeNull();
    expect(await claim(sql)).toBeNull();
  });

  test('reaper: stuck with attempts left → queued, out of attempts → failed, recent → untouched', async () => {
    await sql`insert into scans (domain_id, ip_hash, status, attempts, started_at) values
      (${domainId}, 'retry', 'running', 1, now() - interval '3 minutes'),
      (${domainId}, 'dead',  'running', 3, now() - interval '3 minutes'),
      (${domainId}, 'fresh', 'running', 1, now() - interval '30 seconds')`;
    expect(await reap(sql)).toEqual({ requeued: 1, failed: 1 });
    const rows = await sql`select ip_hash, status, error from scans order by ip_hash`;
    expect(rows).toEqual([
      { ip_hash: 'dead', status: 'failed', error: 'timed out 3 times' },
      { ip_hash: 'fresh', status: 'running', error: null },
      { ip_hash: 'retry', status: 'queued', error: null },
    ]);
  });

  test("a stalled attempt's failure does not fail the retry that is running now", async () => {
    await enqueue(1);
    const stale = await claim(sql);
    await sql`update scans set status = 'queued'`; // the reaper took it back
    const retry = await claim(sql);
    if (!stale || !retry) throw new Error('nothing claimed');
    // Section A with no detections list makes the post-detection builders throw: a bug-level failure.
    const broken: Collector = {
      sections: ['A'],
      timeoutMs: 1_000,
      run: async () => ({ sections: { A: { status: 'ok', data: null } } }),
    };
    await runScan(sql, stale, [broken]);
    const [row] = await sql`select status, error from scans`;
    expect(row).toEqual({ status: 'running', error: null });
  });

  test('the worker saves a partial report when a collector throws or hangs, and stop() waits for it', async () => {
    await enqueue(1);
    const collectors: Collector[] = [
      {
        sections: ['D'],
        timeoutMs: 1_000,
        run: async () => ({ sections: { D: { status: 'ok', data: ['1.2.3.4'] } } }),
      },
      { sections: ['G'], timeoutMs: 1_000, run: async () => Promise.reject(new Error('boom')) },
      { sections: ['M'], timeoutMs: 100, run: () => new Promise(() => {}) },
    ];
    const worker = startWorker(sql, { concurrency: 2, collectors, idleMs: 20 });
    for (let i = 0; i < 100; i++) {
      const [s] = await sql`select status from scans`;
      if (s?.status !== 'queued') break;
      await new Promise((r) => setTimeout(r, 20));
    }
    await worker.stop(); // returns only after the running scan is saved
    const [row] = await sql`select status, report, engine_version from scans`;
    expect(row?.status).toBe('done');
    expect(row?.engine_version).toBe('0.1.0');
    expect(row?.report.sections).toEqual({
      D: { status: 'ok', data: ['1.2.3.4'] },
      F: { status: 'ok', data: { services: [] } }, // built from D's TXT records (none here)
      G: { status: 'unavailable', reason: 'boom' },
      M: { status: 'unavailable', reason: 'timed out after 100 ms' },
    });
    expect(row?.report).toMatchObject({ reportVersion: 1, url: 'https://example.com/' });
  });
});
