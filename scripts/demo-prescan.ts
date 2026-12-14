// Usage: DATABASE_URL=postgres://… node scripts/demo-prescan.ts [host …]
// Pre-scans the demo sites (PLAN §23 "Demo-day safety", GS-35) through the same tables and queries the
// website uses, so a running scanner (apps/scanner) picks them up like any visitor's scan. A site with a
// finished report under 24 h old is left alone: its page loads instantly, and the 24 h cache means nobody
// can start a rescan of it mid-demo. Waits until every scan finishes, then prints each grade.
import postgres from 'postgres';
import { gradeOf } from '../apps/web/lib/case.ts';
import { enqueue, findReusable } from '../apps/web/lib/scans.ts';
import { normalizeTarget } from '../packages/url-safety/src/normalize.ts';

/** docs/demo.md walks through these. Pass hosts as arguments to scan others. */
export const DEMO_SITES = ['astro.build', 'vercel.com', 'netlify.com', 'joomla.org'];

export type Prescanned = { host: string; status: string; letter: string | null };

export async function prescan(
  sql: postgres.Sql,
  hosts: string[],
  { timeoutMs = 5 * 60_000, pollMs = 2_000, log = console.log } = {},
): Promise<Prescanned[]> {
  const ids = new Map<string, string>();
  for (const host of hosts) {
    const reusable = await findReusable(sql, host);
    ids.set(host, reusable?.id ?? (await enqueue(sql, host, 'demo-prescan')));
    log(`${host}: ${reusable ? `already ${reusable.status}` : 'queued'}`);
  }
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const rows = await sql<
      { id: string; status: string; report: Parameters<typeof gradeOf>[0] | null }[]
    >`
      select id, status, report from scans where id = any(${[...ids.values()]}::uuid[])`;
    const finished = rows.every((r) => r.status === 'done' || r.status === 'failed');
    if (finished || Date.now() > deadline)
      return hosts.map((host) => {
        const row = rows.find((r) => r.id === ids.get(host));
        return {
          host,
          status: row?.status ?? 'missing',
          letter: row?.report ? gradeOf(row.report).letter : null,
        };
      });
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

if (import.meta.main) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const targets = (args.length ? args : DEMO_SITES).map(normalizeTarget);
  const bad = targets.find((t) => !t.ok);
  if (bad && !bad.ok) {
    console.error(bad.message);
    process.exit(1);
  }
  const hosts = targets.flatMap((t) => (t.ok ? [t.hostname] : []));
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const base = process.env.SITE_URL ?? 'http://localhost:3000';
  console.log('Waiting for the scanner (start it with `node apps/scanner/src/main.ts`)…');
  const results = await prescan(sql, hosts).finally(() => sql.end());
  for (const r of results)
    console.log(
      `${r.status === 'done' ? 'ok  ' : 'FAIL'} ${r.letter ?? '-'}  ${base}/site/${r.host}  (${r.status})`,
    );
  if (results.some((r) => r.status !== 'done')) process.exit(1);
}
