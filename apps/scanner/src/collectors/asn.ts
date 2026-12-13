// Section B: IP → ASN, provider and country from a local copy of the iptoasn.com dataset (public
// domain, refreshed weekly). Local, so a scan never sends the site's IPs to a third-party API.
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gunzipSync } from 'node:zlib';

export const ASN_DATA_URL = 'https://iptoasn.com/data/ip2asn-combined.tsv.gz';

type Range = { start: bigint; end: bigint; asn: number; country: string; provider: string };
export type AsnDb = { v4: Range[]; v6: Range[] };
export type AsnInfo = { asn: number; provider: string; country: string };

/** IPv4 or IPv6 text → number; null if it isn't one. */
export function ipToBigInt(ip: string): { v6: boolean; n: bigint } | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.some((p) => p > 255)) return null;
    return { v6: false, n: parts.reduce((n, p) => (n << 8n) | BigInt(p), 0n) };
  }
  if (!ip.includes(':')) return null;
  const [head = '', tail, extra] = ip.split('::');
  if (extra !== undefined) return null;
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill('0'), ...t];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return { v6: true, n: groups.reduce((n, g) => (n << 16n) | BigInt(`0x${g}`), 0n) };
}

/** Parses ip2asn-combined.tsv: start, end, AS number, country, description. Unrouted ranges (AS 0) are dropped. */
export function parseAsnTsv(tsv: string): AsnDb {
  const db: AsnDb = { v4: [], v6: [] };
  for (const line of tsv.split('\n')) {
    const [s = '', e = '', asn = '0', country = '', provider = ''] = line.split('\t');
    if (asn === '0') continue;
    const start = ipToBigInt(s);
    const end = ipToBigInt(e);
    if (!start || !end) continue;
    (start.v6 ? db.v6 : db.v4).push({
      start: start.n,
      end: end.n,
      asn: Number(asn),
      country,
      provider: provider.trim(),
    });
  }
  for (const list of [db.v4, db.v6]) list.sort((a, b) => (a.start < b.start ? -1 : 1));
  return db;
}

export function lookupAsn(db: AsnDb, ip: string): AsnInfo | null {
  const parsed = ipToBigInt(ip);
  if (!parsed) return null;
  const list = parsed.v6 ? db.v6 : db.v4;
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = list[mid] as Range;
    if (parsed.n < r.start) hi = mid - 1;
    else if (parsed.n > r.end) lo = mid + 1;
    else return { asn: r.asn, provider: r.provider, country: r.country };
  }
  return null;
}

/** Downloads the dataset when the local copy is missing or older than `maxAgeMs`. */
export async function refreshAsnFile(path: string, maxAgeMs = 7 * 86_400_000): Promise<boolean> {
  const age = await stat(path).then(
    (s) => Date.now() - s.mtimeMs,
    () => Number.POSITIVE_INFINITY,
  );
  if (age < maxAgeMs) return false;
  const res = await fetch(ASN_DATA_URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`ASN download failed: HTTP ${res.status}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.tmp`, new Uint8Array(await res.arrayBuffer()));
  await rename(`${path}.tmp`, path); // atomic: a crash mid-download never leaves a half file
  return true;
}

export async function loadAsnFile(path: string): Promise<AsnDb> {
  return parseAsnTsv(gunzipSync(await readFile(path)).toString('utf8'));
}
