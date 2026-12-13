// The scan's network collectors. Each one fills report sections and, where the engine can use it,
// Signals (DNS records and the certificate issuer feed fingerprints too).
import { type Resolver, resolvePublic } from '@glimstack/url-safety';
import { pageCollector } from '../page/collector.ts';
import type { Collector } from '../runner.ts';
import { type AsnDb, lookupAsn } from './asn.ts';
import { type DnsQuery, lookupDns, systemQuery, toSignalsDns } from './dns.ts';
import { emailSetup } from './email.ts';
import { pageSpeedCollector } from './pagespeed.ts';
import { type Fetch, lookupDomain, systemFetch } from './rdap.ts';
import { fetchTls, summarizeTls } from './tls.ts';

const hostnameOf = (url: string) => new URL(url).hostname;

/** Sections D (DNS) and E (email), from one set of lookups. */
export function dnsCollector(query: DnsQuery = systemQuery()): Collector {
  return {
    sections: ['D', 'E'],
    timeoutMs: 10_000,
    run: async (url) => {
      const records = await lookupDns(hostnameOf(url), query);
      return {
        sections: {
          D: { status: 'ok', data: records },
          E: { status: 'ok', data: emailSetup(records) },
        },
        signals: { dns: toSignalsDns(records) },
      };
    },
  };
}

/** Section G (TLS), against the first vetted public address. */
export function tlsCollector(resolve?: Resolver): Collector {
  return {
    sections: ['G'],
    timeoutMs: 10_000,
    run: async (url, signal) => {
      const hostname = hostnameOf(url);
      const [address] = await resolvePublic(hostname, resolve ? { resolve } : {});
      const summary = summarizeTls(await fetchTls(hostname, address as string, signal));
      return {
        sections: { G: { status: 'ok', data: summary } },
        signals: summary.issuer ? { certIssuer: summary.issuer } : {},
      };
    },
  };
}

/** Section B (hosting): every vetted address with its network owner. `getDb` is null until the data loads. */
export function hostingCollector(getDb: () => AsnDb | null, resolve?: Resolver): Collector {
  return {
    sections: ['B'],
    timeoutMs: 10_000,
    run: async (url) => {
      const db = getDb();
      if (!db) throw new Error('IP ownership data is not loaded yet');
      const ips = await resolvePublic(hostnameOf(url), resolve ? { resolve } : {});
      const addresses = ips.map((ip) => ({
        ip,
        ...(lookupAsn(db, ip) ?? { asn: null, provider: null, country: null }),
      }));
      return {
        sections: {
          B: { status: 'ok', data: { addresses, ipv6: ips.some((ip) => ip.includes(':')) } },
        },
      };
    },
  };
}

/** Section M (domain registration). */
export function domainCollector(fetchJson: Fetch = systemFetch): Collector {
  return {
    sections: ['M'],
    timeoutMs: 15_000,
    run: async (url) => ({
      sections: { M: { status: 'ok', data: await lookupDomain(hostnameOf(url), fetchJson) } },
    }),
  };
}

export const defaultCollectors = (getAsnDb: () => AsnDb | null): Collector[] => [
  pageCollector(),
  dnsCollector(),
  tlsCollector(),
  hostingCollector(getAsnDb),
  domainCollector(),
  // Core Web Vitals for J only with a key: keyless PSI has a quota of 0.
  ...(process.env.PAGESPEED_API_KEY ? [pageSpeedCollector(process.env.PAGESPEED_API_KEY)] : []),
];
