// Section D (DNS) and the raw records for section E (email). PLAN §8 rows D, E.
import { Resolver } from 'node:dns/promises';
import type { DnsType } from '@glimstack/engine';

export type RecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'TXT' | 'CAA';
/** One DNS question. Injectable, so tests replay recorded answers and never touch real DNS. */
export type DnsQuery = (name: string, type: RecordType) => Promise<unknown[]>;

/** Errors that mean "this resolver didn't answer", as opposed to "no such record". */
const NO_ANSWER = new Set(['ETIMEOUT', 'ESERVFAIL', 'ECONNREFUSED', 'EREFUSED', 'EBADRESP']);
const PUBLIC_RESOLVERS = ['1.1.1.1', '8.8.8.8'];

/**
 * The system resolver, with one retry through public resolvers when it doesn't answer: some routers
 * drop large UDP answers (long TXT/SPF records), and the public resolvers answer them over TCP.
 * One quick try each (1.5 s, then 2 s) keeps the worst case near 3.5 s, well inside the collector's 10 s.
 */
export function systemQuery(timeoutMs = 1_500, fallback = PUBLIC_RESOLVERS): DnsQuery {
  const resolver = new Resolver({ timeout: timeoutMs, tries: 1 });
  const backup = new Resolver({ timeout: 2_000, tries: 1 });
  backup.setServers(fallback);
  const ask =
    (r: Resolver): DnsQuery =>
    (name, type) =>
      r.resolve(name, type) as Promise<unknown[]>;
  return withFallback(ask(resolver), ask(backup));
}

/** Asks `backup` only when `primary` gave no answer at all ("no such record" is an answer). */
export function withFallback(primary: DnsQuery, backup: DnsQuery): DnsQuery {
  return async (name, type) => {
    try {
      return await primary(name, type);
    } catch (error) {
      if (!NO_ANSWER.has((error as { code?: string }).code ?? '')) throw error;
      return backup(name, type);
    }
  };
}

export type DnsRecords = {
  a: string[];
  aaaa: string[];
  cname: string[];
  mx: { exchange: string; priority: number }[];
  ns: string[];
  txt: string[];
  caa: string[];
  /** TXT at `_dmarc.<domain>`. */
  dmarc: string[];
  /** Questions DNS never answered (`TYPE name`): their lists above are unknown, not empty. */
  unanswered: string[];
};

const host = (s: string) => s.toLowerCase().replace(/\.$/, '');
/** "No such record" answers: an empty list, not a failure. */
const EMPTY = new Set(['ENODATA', 'ENOTFOUND']);

/**
 * Asks every question in parallel. A record type that fails for another reason (timeout, SERVFAIL)
 * is left empty; only when every question fails does this throw (the section becomes unavailable).
 */
export async function lookupDns(hostname: string, query: DnsQuery): Promise<DnsRecords> {
  // shortcut: email records are read from the hostname minus a leading "www."; a public-suffix
  // lookup would find the registrable domain for other subdomains too. Upgrade when reports need it.
  const mailDomain = hostname.replace(/^www\./, '');
  const unanswered: string[] = [];
  const ask = async (name: string, type: RecordType) => {
    try {
      return await query(name, type);
    } catch (error) {
      if (!EMPTY.has((error as { code?: string }).code ?? '')) unanswered.push(`${type} ${name}`);
      return [];
    }
  };
  const [a, aaaa, cname, mx, ns, txt, caa, dmarc] = await Promise.all([
    ask(hostname, 'A'),
    ask(hostname, 'AAAA'),
    ask(hostname, 'CNAME'),
    ask(mailDomain, 'MX'),
    ask(mailDomain, 'NS'),
    ask(mailDomain, 'TXT'),
    ask(mailDomain, 'CAA'),
    ask(`_dmarc.${mailDomain}`, 'TXT'),
  ]);
  if (unanswered.length === 8) throw new Error('DNS did not answer');
  const texts = (rows: unknown[]) => (rows as string[][]).map((chunks) => chunks.join(''));
  return {
    a: a as string[],
    aaaa: aaaa as string[],
    cname: (cname as string[]).map(host),
    mx: (mx as { exchange: string; priority: number }[])
      .map((r) => ({ exchange: host(r.exchange), priority: r.priority }))
      .sort((x, y) => x.priority - y.priority || (x.exchange < y.exchange ? -1 : 1)),
    ns: (ns as string[]).map(host).sort(),
    txt: texts(txt).sort(),
    caa: (caa as Record<string, string | number>[]).map((r) => {
      const tag = Object.keys(r).find((k) => k !== 'critical' && k !== 'type') ?? '';
      return `${r.critical ?? 0} ${tag} "${r[tag]}"`;
    }),
    dmarc: texts(dmarc).filter((t) => /^v=dmarc1/i.test(t)),
    unanswered: unanswered.sort(),
  };
}

/** The engine's `Signals.dns` (fingerprints match on these record types). */
export function toSignalsDns(r: DnsRecords): Partial<Record<DnsType, string[]>> {
  return {
    a: r.a,
    aaaa: r.aaaa,
    cname: r.cname,
    mx: r.mx.map((m) => m.exchange),
    ns: r.ns,
    txt: r.txt,
  };
}
