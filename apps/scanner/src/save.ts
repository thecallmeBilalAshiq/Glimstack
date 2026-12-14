// Step 4 of the loop (PLAN §9): store the report and update the domain's stack history (§8 row P).
import {
  type Detection,
  ENGINE_VERSION,
  FINGERPRINTS_VERSION,
  type Report,
} from '@glimstack/engine';
import type postgres from 'postgres';
import type { Claimed } from './queue.ts';

/**
 * One transaction. Stack history changes only when section A is `ok`: a blocked or failed page
 * says nothing about which technologies are gone, so it must not mark any as removed.
 */
export async function saveScan(sql: postgres.Sql, job: Claimed, report: Report): Promise<void> {
  await sql.begin(async (tx) => {
    const done = await tx`
      update scans set status = 'done', report = ${tx.json(report as unknown as postgres.JSONValue)},
             engine_version = ${ENGINE_VERSION}, fingerprints_version = ${FINGERPRINTS_VERSION},
             finished_at = now(), error = null
       where id = ${job.id} and status = 'running' and attempts = ${job.attempts}
      returning domain_id`;
    // Not ours any more (the reaper requeued it after a stall, maybe already re-claimed): the newer attempt saves.
    if (done.length === 0) return;
    const a = report.sections.A;
    if (a?.status !== 'ok') return;
    const found = a.data as Detection[];
    const slugs = found.map((d) => d.slug);
    const versions = found.map((d) => d.version ?? null);
    if (slugs.length > 0) {
      // A version missed this time keeps the last one seen: version patterns are flakier than presence.
      await tx`
        insert into domain_technologies (domain_id, technology, version, first_seen, last_seen)
        select ${job.domainId}, t, v, now(), now() from unnest(${slugs}::text[], ${versions}::text[]) as u(t, v)
        on conflict (domain_id, technology) do update
          set version = coalesce(excluded.version, domain_technologies.version),
              last_seen = now(), removed_at = null`;
    }
    await tx`
      update domain_technologies set removed_at = now()
       where domain_id = ${job.domainId} and removed_at is null and technology <> all(${slugs}::text[])`;
  });
}
