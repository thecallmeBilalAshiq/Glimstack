// Scan queries for the API (PLAN §11) and the report page (§8). Server-only, like lib/db.ts.
import { createHash } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { type Report, withholdCritical } from '@glimstack/engine';
import type postgres from 'postgres';

/** Every report leaves the server through this: critical security details stay with owners (PLAN §25). */
const shown = (report: Report | null) => report && withholdCritical(report);

/** New scans per IP hash per 24 h (PLAN §12). */
export const DAILY_LIMIT = 20;

export type ScanStatus = 'queued' | 'running' | 'done' | 'failed';

/** Every API error has this shape (PLAN §11). */
export const fail = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json({ error: { code, message } }, { status, headers });

/**
 * The address the daily limits count, from headers Vercel sets (it overwrites any value the client sent).
 * IPv6 counts per /64: one subscriber usually holds a whole /64, so per-address limits are free to dodge.
 */
export const clientIp = (h: Headers) => {
  const ip =
    h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip')?.trim() || 'unknown';
  if (!isIPv6(ip) || ip.includes('.')) return ip; // IPv4, IPv4-mapped IPv6, or 'unknown'
  const [head = '', tail] = ip.split('::');
  const h4 = head ? head.split(':') : [];
  const t4 = tail ? tail.split(':') : [];
  const groups =
    tail === undefined ? h4 : [...h4, ...Array(8 - h4.length - t4.length).fill('0'), ...t4];
  return `${groups
    .slice(0, 4)
    .map((g) => Number.parseInt(g, 16).toString(16))
    .join(':')}::/64`;
};

export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error('IP_HASH_SALT is not set');
  return createHash('sha256')
    .update(salt + ip)
    .digest('hex');
}

/** A finished scan under 24 h old (preferred), else one still queued or running, else null. */
export async function findReusable(sql: postgres.Sql, hostname: string) {
  const [row] = await sql<{ id: string; status: ScanStatus; report: Report | null }[]>`
    select s.id, s.status, s.report from scans s join domains d on d.id = s.domain_id
     where d.hostname = ${hostname}
       and (s.status in ('queued', 'running')
            or (s.status = 'done' and s.finished_at > now() - interval '24 hours'))
     order by s.status = 'done' desc, s.created_at desc
     limit 1`;
  return row ? { ...row, report: shown(row.report) } : null;
}

/** Scans this IP hash started in the last 24 h, and seconds until the oldest one stops counting. */
export async function recentScans(sql: postgres.Sql, ipHash: string) {
  const [row] = await sql<{ count: number; retry_after: number | null }[]>`
    select count(*)::int as count,
           ceil(extract(epoch from min(created_at) + interval '24 hours' - now()))::int as retry_after
      from scans where ip_hash = ${ipHash} and created_at > now() - interval '24 hours'`;
  return { count: row?.count ?? 0, retryAfter: Math.max(1, row?.retry_after ?? 1) };
}

/** Upserts the domain and queues a scan for it. */
export async function enqueue(
  sql: postgres.Sql,
  hostname: string,
  ipHash: string,
): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    with d as (insert into domains (hostname) values (${hostname})
               on conflict (hostname) do update set hostname = excluded.hostname
               returning id)
    insert into scans (domain_id, ip_hash) select id, ${ipHash} from d returning id`;
  if (!row) throw new Error('enqueue returned no row');
  return row.id;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `{ status, report?, queuePosition? }` for the polling endpoint, or null when there's no such scan. */
export async function getScan(sql: postgres.Sql, id: string) {
  if (!UUID.test(id)) return null; // Postgres would throw on a malformed uuid
  const [row] = await sql<{ status: ScanStatus; report: Report | null; pos: number | null }[]>`
    select s.status, s.report,
           case when s.status = 'queued' then
             (select count(*)::int from scans q where q.status = 'queued' and q.created_at <= s.created_at)
           end as pos
      from scans s where s.id = ${id}`;
  if (!row) return null;
  return {
    status: row.status,
    ...(row.status === 'done' && { report: shown(row.report) }),
    ...(row.pos !== null && { queuePosition: row.pos }),
  };
}

export type HistoryRow = {
  technology: string;
  version: string | null;
  first_seen: Date;
  last_seen: Date;
  removed_at: Date | null;
};

/**
 * What the report page needs: the latest finished report, the newest scan of any status, stack history.
 * `owner`: the viewer is the DNS-verified owner (lib/owner.ts ownerState), so critical details stay in.
 */
export async function loadSite(sql: postgres.Sql, hostname: string, owner = false) {
  const [[done], [last], history] = await Promise.all([
    sql<{ report: Report; finished_at: Date; case_no: number }[]>`
      select s.report, s.finished_at, d.id::int as case_no from scans s join domains d on d.id = s.domain_id
       where d.hostname = ${hostname} and s.status = 'done'
       order by s.finished_at desc limit 1`,
    sql<{ id: string; status: ScanStatus; created_at: Date }[]>`
      select s.id, s.status, s.created_at from scans s join domains d on d.id = s.domain_id
       where d.hostname = ${hostname} order by s.created_at desc limit 1`,
    sql<HistoryRow[]>`
      select t.technology, t.version, t.first_seen, t.last_seen, t.removed_at
        from domain_technologies t join domains d on d.id = t.domain_id
       where d.hostname = ${hostname}
       order by t.removed_at desc nulls first, t.first_seen desc, t.technology`,
  ]);
  return {
    report: owner ? (done?.report ?? null) : shown(done?.report ?? null),
    finishedAt: done?.finished_at ?? null,
    /** The domain's row id: its case number in the case-file view (GS-33). */
    caseNo: done?.case_no ?? null,
    pendingId: last && (last.status === 'queued' || last.status === 'running') ? last.id : null,
    lastFailed: last?.status === 'failed',
    history: [...history],
  };
}
