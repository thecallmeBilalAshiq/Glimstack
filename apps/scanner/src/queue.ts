// The job queue is the `scans` table (PLAN §9, §10). Claiming uses `for update skip locked`, so any
// number of workers can poll at once and each queued scan goes to exactly one of them.
import type postgres from 'postgres';

export type Claimed = { id: string; domainId: string; hostname: string; attempts: number };

/** Takes the oldest queued scan and marks it running, or returns null when the queue is empty. */
export async function claim(sql: postgres.Sql): Promise<Claimed | null> {
  const [row] = await sql`
    update scans s
       set status = 'running', started_at = now(), attempts = attempts + 1
      from domains d
     where s.id = (select id from scans
                    where status = 'queued'
                    order by created_at
                    for update skip locked
                    limit 1)
       and d.id = s.domain_id
    returning s.id, s.domain_id, d.hostname, s.attempts`;
  return row
    ? {
        id: row.id,
        domainId: String(row.domain_id),
        hostname: row.hostname,
        attempts: row.attempts,
      }
    : null;
}

/** A scan running longer than this is presumed dead (its worker crashed or was killed). */
export const STUCK_AFTER = '2 minutes';
export const MAX_ATTEMPTS = 3;

/** Requeues stuck scans with attempts left, fails the rest. Returns how many moved each way. */
export async function reap(sql: postgres.Sql): Promise<{ requeued: number; failed: number }> {
  const rows = await sql`
    update scans
       set status = case when attempts < ${MAX_ATTEMPTS} then 'queued' else 'failed' end,
           error = case when attempts < ${MAX_ATTEMPTS} then error else 'timed out ' || attempts || ' times' end,
           started_at = case when attempts < ${MAX_ATTEMPTS} then null else started_at end,
           finished_at = case when attempts < ${MAX_ATTEMPTS} then null else now() end
     where status = 'running' and started_at < now() - ${STUCK_AFTER}::interval
    returning status`;
  const requeued = rows.filter((r) => r.status === 'queued').length;
  return { requeued, failed: rows.length - requeued };
}
