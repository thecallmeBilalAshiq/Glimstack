// Section N: the company's social profiles, email and phone, from links on the page (PLAN §8 row N).
// Company data only (CLAUDE.md): personal profiles (LinkedIn /in/) never count, an email counts only
// when it is a role mailbox (info@, sales@…) on the site's own domain, and phones come only from
// `tel:` links on the scanned page.
import { hostOf } from '../analyzers/security.ts';
import DATA from './contact.json' with { type: 'json' };
import { siteOf } from './third-parties.ts';

export type Contact = {
  social: { network: string; url: string }[];
  emails: string[];
  phones: string[];
};

const NETWORKS = DATA.networks.map((n: { name: string; hosts: string[]; path?: string }) => ({
  ...n,
  path: n.path ? new RegExp(n.path, 'i') : null,
}));
const NOT_PROFILE = new RegExp(DATA.notProfiles, 'i');
const ROLES = new Set(DATA.roleMailboxes);
const EMAIL = /^([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})$/;
const MAX = { social: 20, emails: 5, phones: 3 };

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function buildContact(pageUrl: string, links: readonly string[]): Contact {
  const own = siteOf(hostOf(pageUrl) ?? '');
  const social = new Map<string, string>(); // url → network
  const emails = new Set<string>();
  const phones = new Set<string>();
  for (const link of links) {
    // `URL` isn't in the engine's lib (no browser or Node APIs), so links are split by hand: scheme, then path.
    const [, scheme = '', rest = ''] = /^([a-z][a-z\d+.-]*):([^?#]*)/i.exec(link.trim()) ?? [];
    const protocol = scheme.toLowerCase();
    if (protocol === 'mailto') {
      for (const addr of decode(rest).toLowerCase().split(',')) {
        const m = addr.trim().match(EMAIL);
        // Plus-addressing (sales+web@) is still the role mailbox.
        if (m && ROLES.has(m[1]?.split('+')[0] ?? '') && siteOf(m[2] ?? '') === own)
          emails.add(m[0]);
      }
    } else if (protocol === 'tel') {
      const raw = decode(rest);
      const digits = raw.replace(/\D/g, '');
      if (digits.length >= 7 && digits.length <= 15)
        phones.add(`${raw.trim().startsWith('+') ? '+' : ''}${digits}`);
    } else if (protocol === 'https' || protocol === 'http') {
      const [, authority = '', pathname = ''] = /^\/\/([^/]*)(.*)$/.exec(rest) ?? [];
      const host = (/^(?:.*@)?([^:]*)/.exec(authority)?.[1] ?? '')
        .toLowerCase()
        .replace(/^(www|m|mobile)\./, '');
      const path = pathname.replace(/\/+$/, '');
      const net = NETWORKS.find((n) => n.hosts.includes(host));
      if (!net || !path || NOT_PROFILE.test(path) || (net.path && !net.path.test(path))) continue;
      // Without a path rule the first segment is the account (github.com/org/repo → github.com/org).
      const clean = `https://${host}${net.path ? path : path.match(/^\/[^/]+/)?.[0]}`;
      if (!social.has(clean)) social.set(clean, net.name);
    }
  }
  return {
    social: [...social].map(([url, network]) => ({ network, url })).slice(0, MAX.social),
    emails: [...emails].slice(0, MAX.emails),
    phones: [...phones].slice(0, MAX.phones),
  };
}
