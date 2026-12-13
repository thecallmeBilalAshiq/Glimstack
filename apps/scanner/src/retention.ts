// Keeps the database inside the free tier (PLAN §10 "Old scans"): per domain, the latest `keep`
// finished scans stay and older ones go. Scans under 24 h old always stay, because the daily scan
// limit (GS-21) counts them. Queued and running scans are never touched.
import type postgres from 'postgres';

export const KEEP_SCANS = 5;

export async function pruneScans(sql: postgres.Sql, keep = KEEP_SCANS): Promise<number> {
  const rows = await sql`
    delete from scans s
     using (select id, row_number() over (partition by domain_id order by finished_at desc nulls last, created_at desc) as rn
              from scans where status in ('done', 'failed')) r
     where s.id = r.id and r.rn > ${keep} and s.created_at < now() - interval '24 hours'
    returning s.id`;
  return rows.length;
}
