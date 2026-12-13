// Section M: registrar and registration dates from RDAP (the JSON successor to WHOIS), found via
// IANA's bootstrap file and fetched through safeFetch (registry servers are still the internet).
import { safeFetch } from '@glimstack/url-safety';

export type Fetch = (url: string) => Promise<{ status: number; json: unknown }>;

export const systemFetch: Fetch = async (url) => {
  const r = await safeFetch(url, { maxBytes: 2 * 1024 * 1024, timeoutMs: 8_000 });
  let json: unknown = null;
  try {
    json = JSON.parse(new TextDecoder().decode(r.body));
  } catch {} // a non-JSON answer is treated like no data
  return { status: r.status, json };
};

export type Domain = {
  domain: string;
  registrar: string | null;
  created: string | null;
  expires: string | null;
  ageDays: number | null;
};

const BOOTSTRAP = 'https://data.iana.org/rdap/dns.json';
let bootstrap: { at: number; services: [string[], string[]][] } | undefined;

async function baseFor(tld: string, fetchJson: Fetch): Promise<string | null> {
  if (!bootstrap || Date.now() - bootstrap.at > 86_400_000) {
    const r = await fetchJson(BOOTSTRAP);
    const services = (r.json as { services?: [string[], string[]][] } | null)?.services;
    if (!services) throw new Error('RDAP bootstrap unavailable');
    bootstrap = { at: Date.now(), services };
  }
  const urls = bootstrap.services.find(([tlds]) => tlds.includes(tld))?.[1] ?? [];
  const base = urls.find((u) => u.startsWith('https://')) ?? urls[0];
  return base ? (base.endsWith('/') ? base : `${base}/`) : null;
}

type Rdap = {
  events?: { eventAction?: string; eventDate?: string }[];
  entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, unknown][]] }[];
};

export function parseRdap(domain: string, rdap: Rdap, now = new Date()): Domain {
  const event = (action: string) =>
    rdap.events?.find((e) => e.eventAction === action)?.eventDate ?? null;
  const registrar = rdap.entities?.find((e) => e.roles?.includes('registrar'));
  const fn = registrar?.vcardArray?.[1]?.find((f) => f[0] === 'fn')?.[3];
  const created = event('registration');
  return {
    domain,
    registrar: typeof fn === 'string' ? fn : null,
    created,
    expires: event('expiration'),
    ageDays: created
      ? Math.floor((now.getTime() - new Date(created).getTime()) / 86_400_000)
      : null,
  };
}

/**
 * Tries the hostname minus www., then its last two labels.
 * shortcut: no public-suffix list, so shop.example.co.uk falls back to "co.uk" (which RDAP rejects);
 * upgrade when such domains matter.
 */
export async function lookupDomain(
  hostname: string,
  fetchJson: Fetch = systemFetch,
): Promise<Domain> {
  const bare = hostname.replace(/^www\./, '');
  const candidates = [...new Set([bare, bare.split('.').slice(-2).join('.')])];
  const tld = bare.split('.').at(-1) ?? '';
  const base = await baseFor(tld, fetchJson);
  if (!base) throw new Error(`no RDAP service for .${tld}`);
  for (const domain of candidates) {
    const r = await fetchJson(`${base}domain/${domain}`);
    if (r.status === 200 && r.json) return parseRdap(domain, r.json as Rdap);
  }
  throw new Error('domain not found in RDAP');
}

/** Tests only. */
export const resetBootstrap = () => {
  bootstrap = undefined;
};
