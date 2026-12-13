// The scan's network collectors. Each one fills report sections and, where the engine can use it,
// Signals (DNS records and the certificate issuer feed fingerprints too).
import { type Resolver, resolvePublic } from '@glimstack/url-safety';
import { pageCollector } from '../page/collector.ts';
import type { Collector } from '../runner.ts';
import { type DnsQuery, lookupDns, systemQuery, toSignalsDns } from './dns.ts';
import { emailSetup } from './email.ts';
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

export const defaultCollectors = (): Collector[] => [
  pageCollector(),
  dnsCollector(),
  tlsCollector(),
];
