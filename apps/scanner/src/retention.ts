// Keeps the database inside the free tier (PLAN §10 "Old scans"): per domain, the latest `keep`
// reports (done) and the latest `keep` failures stay and older ones go, so failed rescans never push out
// a domain's last report. Scans under 24 h old always stay, because the daily scan limit (GS-21) counts
// them. Queued and running scans are never touched.
import type postgres from 'postgres';

export const KEEP_SCANS = 5;

/** Deletes screenshot objects by path; rejects if Storage didn't confirm. */
export type RemoveObjects = (paths: string[]) => Promise<void>;

/**
 * Screenshots go first, rows second (GS-37): if Storage fails, the rows that point at screenshots stay
 * and are retried next hour, so no object is ever orphaned. Rows without a screenshot always go.
 */
export async function pruneScans(
  sql: postgres.Sql,
  keep = KEEP_SCANS,
  removeObjects?: RemoveObjects,
): Promise<number> {
  const doomed = await sql<{ id: string; path: string | null }[]>`
    select s.id, s.report -> 'sections' -> 'O' -> 'data' ->> 'path' as path
      from scans s
      join (select id, row_number() over (partition by domain_id, status order by finished_at desc nulls last, created_at desc) as rn
              from scans where status in ('done', 'failed')) r on r.id = s.id
     where r.rn > ${keep} and s.created_at < now() - interval '24 hours'`;
  const paths = doomed.flatMap((r) => (r.path ? [r.path] : []));
  let removed = true;
  if (paths.length > 0 && removeObjects) {
    removed = await removeObjects(paths).then(
      () => true,
      () => false,
    );
  }
  const ids = doomed.filter((r) => removed || !r.path).map((r) => r.id);
  if (ids.length === 0) return 0;
  const rows = await sql`delete from scans where id = any(${ids}::uuid[]) returning id`;
  return rows.length;
}
