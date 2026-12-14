// Owner verification by DNS TXT (PLAN §25, GS-31). No accounts: the token lives in an httpOnly cookie
// scoped to /site/<host>, and the database keeps only its SHA-256. Server-only, like lib/db.ts.
import { createHash, randomBytes } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import type postgres from 'postgres';

export const COOKIE = 'glimstack_owner';
export const PREFIX = 'glimstack-verify=';
/** New tokens per IP hash per 24 h. */
export const TOKEN_LIMIT = 5;
/** 32 random bytes, base64url. Anything else in the cookie is ignored without a database query. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** TXT records at a name, each one's chunks as Node returns them. Injectable for tests. */
export type Txt = (name: string) => Promise<string[][]>;

const EMPTY = new Set(['ENODATA', 'ENOTFOUND']);
const primary = new Resolver({ timeout: 1_500, tries: 1 });
const backup = new Resolver({ timeout: 2_000, tries: 1 });
backup.setServers(['1.1.1.1', '8.8.8.8']);
/** The system resolver, then public resolvers when it gave no answer (D-065). "No record" is []. */
export const systemTxt: Txt = (name) =>
  primary
    .resolveTxt(name)
    .catch((e: { code?: string }) => (EMPTY.has(e.code ?? '') ? [] : backup.resolveTxt(name)));

/** Set-Cookie for the token: only /site/<host> pages ever receive it. */
export const ownerCookie = (hostname: string, token: string) =>
  `${COOKIE}=${token}; Path=/site/${hostname}; Max-Age=${30 * 86_400}; HttpOnly; Secure; SameSite=Strict`;

/** Tokens this IP hash got in the last 24 h, and seconds until the oldest one stops counting. */
export async function recentTokens(sql: postgres.Sql, ipHash: string) {
  const [row] = await sql<{ count: number; retry_after: number | null }[]>`
    select count(*)::int as count,
           ceil(extract(epoch from min(created_at) + interval '24 hours' - now()))::int as retry_after
      from domain_verifications where ip_hash = ${ipHash} and created_at > now() - interval '24 hours'`;
  return { count: row?.count ?? 0, retryAfter: Math.max(1, row?.retry_after ?? 1) };
}

/** A new token for a domain we have scanned (null otherwise). The caller shows it once; only its hash is kept. */
export async function issueToken(sql: postgres.Sql, hostname: string, ipHash: string) {
  const token = randomBytes(32).toString('base64url');
  const rows = await sql`
    insert into domain_verifications (domain_id, token_hash, ip_hash)
    select id, ${sha256(token)}, ${ipHash} from domains where hostname = ${hostname}
    returning id`;
  return rows.length ? token : null;
}

export type OwnerState = 'none' | 'pending' | 'verified';

/**
 * `verified` only while the cookie's token belongs to this domain AND `glimstack-verify=<token>` is live
 * in its DNS right now, so removing the record locks the details again. `pending`: a live token whose
 * record isn't (or is no longer) there. Unverified tokens die after 24 h; verified ones live with the record.
 */
export async function ownerState(
  sql: postgres.Sql,
  hostname: string,
  token: string | undefined,
  txt: Txt = systemTxt,
): Promise<OwnerState> {
  if (!token || !TOKEN.test(token)) return 'none';
  const [row] = await sql<{ id: string }[]>`
    select v.id from domain_verifications v join domains d on d.id = v.domain_id
     where d.hostname = ${hostname} and v.token_hash = ${sha256(token)}
       and (v.verified_at is not null or v.created_at > now() - interval '24 hours')`;
  if (!row) return 'none';
  // shortcut: one DNS lookup per owner page view (no cache); fine while owners are few, cache if DNS gets slow.
  const records = await txt(hostname).catch(() => []); // DNS failure fails closed
  if (!records.some((r) => r.join('') === PREFIX + token)) return 'pending';
  await sql`update domain_verifications set verified_at = now() where id = ${row.id} and verified_at is null`;
  return 'verified';
}
