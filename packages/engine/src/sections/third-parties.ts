// Section L: every outside host the page contacted, grouped by the company behind it (PLAN §8 row L).
import { hostOf } from '../analyzers/security.ts';
import OWNERS from './owners.json' with { type: 'json' };

export type ThirdParties = { owners: { owner: string; hosts: string[] }[]; hosts: number };

const OWNER_OF = new Map(
  Object.entries(OWNERS).flatMap(([owner, domains]) => domains.map((d) => [d, owner] as const)),
);

/**
 * The registrable domain: `a.b.example.co.uk` → `example.co.uk`.
 * shortcut: two labels, three under a 2-letter TLD with a generic second level (co, com, org…);
 * misses e.g. `*.github.io` tenants. Upgrade with the public-suffix list when owners look wrong.
 */
export function siteOf(host: string): string {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  const n =
    parts.length > 2 &&
    /^[a-z]{2}$/.test(parts.at(-1) ?? '') &&
    /^(co|com|org|net|ac|gov|edu)$/.test(parts.at(-2) ?? '')
      ? 3
      : 2;
  return parts.slice(-n).join('.');
}

const ownerOf = (host: string): string => {
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const owner = OWNER_OF.get(parts.slice(i).join('.'));
    if (owner) return owner;
  }
  return siteOf(host); // unknown company: the domain itself is the best name we have
};

export function buildThirdParties(pageUrl: string, hosts: readonly string[]): ThirdParties {
  const own = siteOf(hostOf(pageUrl) ?? '');
  const groups = new Map<string, string[]>();
  const outside = [...new Set(hosts.map((h) => h.toLowerCase()))].filter(
    (h) => h.includes('.') && siteOf(h) !== own, // "" is a data: or blob: request
  );
  for (const h of outside.sort()) {
    const owner = ownerOf(h);
    groups.set(owner, [...(groups.get(owner) ?? []), h]);
  }
  return {
    owners: [...groups]
      .map(([owner, hs]) => ({ owner, hosts: hs }))
      .sort((a, b) => b.hosts.length - a.hosts.length || a.owner.localeCompare(b.owner)),
    hosts: outside.length,
  };
}
