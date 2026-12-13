// Vulnerable libraries (PLAN §25, GS-30): detected library + version → OSV.dev. One batched query
// finds which libraries have any vulnerabilities; only those get a full query for summaries and ratings.
import type { Detection, Finding, Severity } from '@glimstack/engine';
import { type SafeFetchOptions, type SafeFetchResponse, safeFetch } from '@glimstack/url-safety';
import NPM from './osv-packages.json' with { type: 'json' };

export type Fetcher = (url: string, opts: SafeFetchOptions) => Promise<SafeFetchResponse>;

const OSV = 'https://api.osv.dev/v1';
const DAY = 86_400_000;
const MAX_CACHED = 1_000;

type OsvVuln = {
  id: string;
  summary?: string;
  aliases?: string[];
  database_specific?: { severity?: string };
};

// shortcut: in-process cache, lost on restart and per worker; move to Postgres if OSV traffic matters.
const cache = new Map<string, { at: number; findings: Finding[] }>();
export const clearOsvCache = () => cache.clear();

/** GitHub's rating on the advisory (CRITICAL/HIGH/MODERATE/LOW). */
// shortcut: advisories without that rating count as medium; parse the CVSS vector if that shows up for npm.
const SEVERITY: Record<string, Severity> = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MODERATE: 'medium',
  MEDIUM: 'medium',
  LOW: 'low',
};

async function post<T>(fetcher: Fetcher, path: string, body: unknown): Promise<T> {
  const r = await fetcher(`${OSV}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    maxBytes: 10 * 1024 * 1024,
    timeoutMs: 8_000,
  });
  if (r.status !== 200) throw new Error(`OSV.dev answered ${r.status}`);
  return JSON.parse(new TextDecoder().decode(r.body)) as T;
}

/** Findings for every detected library we can map to npm. Throws when OSV.dev is down. */
export async function vulnerableLibraries(
  detections: Detection[],
  fetcher: Fetcher = safeFetch,
  now = Date.now(),
): Promise<{ checked: number; findings: Finding[] }> {
  const libs = detections.flatMap((d) => {
    const npm = (NPM as Record<string, string>)[d.slug];
    return npm && d.version ? [{ name: d.name, npm, version: d.version }] : [];
  });
  const key = (l: { npm: string; version: string }) => `${l.npm}@${l.version}`;
  const todo = libs.filter((l) => !((cache.get(key(l))?.at ?? -Infinity) > now - DAY));
  if (todo.length) {
    const query = (l: (typeof todo)[number]) => ({
      package: { name: l.npm, ecosystem: 'npm' },
      version: l.version,
    });
    const batch = await post<{ results: { vulns?: { id: string }[] }[] }>(fetcher, '/querybatch', {
      queries: todo.map(query),
    });
    // shortcut: OSV pages results over 1,000 vulns per query; no library we map comes close.
    const fresh = await Promise.all(
      todo.map(async (l, i): Promise<Finding[]> => {
        if (!batch.results[i]?.vulns?.length) return [];
        const { vulns = [] } = await post<{ vulns?: OsvVuln[] }>(fetcher, '/query', query(l));
        return vulns.map((v) => ({
          check: 'vulnerable-library',
          severity: SEVERITY[v.database_specific?.severity ?? ''] ?? 'medium',
          title: `${l.name} ${l.version}: ${v.summary ?? v.id}`,
          details: [
            `https://osv.dev/vulnerability/${v.id}`,
            ...(v.aliases ?? []).filter((a) => a.startsWith('CVE-')),
          ],
        }));
      }),
    );
    todo.forEach((l, i) => {
      cache.delete(key(l)); // re-insert so Map order stays oldest-first
      cache.set(key(l), { at: now, findings: fresh[i] ?? [] });
    });
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
  }
  return { checked: libs.length, findings: libs.flatMap((l) => cache.get(key(l))?.findings ?? []) };
}
