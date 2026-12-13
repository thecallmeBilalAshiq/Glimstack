// Replays real data: ip2asn rows for known IPs and an RDAP answer for github.com.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test } from 'vitest';
import { ipToBigInt, lookupAsn, parseAsnTsv } from '../src/collectors/asn.ts';
import { domainCollector, hostingCollector } from '../src/collectors/index.ts';
import { type Fetch, lookupDomain, parseRdap, resetBootstrap } from '../src/collectors/rdap.ts';

const read = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

describe('ASN lookup (real iptoasn rows)', () => {
  const db = parseAsnTsv(read('ip2asn-sample.tsv'));

  test('known IPv4 and IPv6 addresses map to their networks', () => {
    expect(lookupAsn(db, '8.8.8.8')).toEqual({
      asn: 15169,
      provider: 'GOOGLE - Google LLC',
      country: 'US',
    });
    expect(lookupAsn(db, '140.82.112.3')?.asn).toBe(36459);
    expect(lookupAsn(db, '2606:4700:4700::1111')?.asn).toBe(13335);
    expect(lookupAsn(db, '2a03:2880:f10c:83:face:b00c:0:25de')?.provider).toMatch(/FACEBOOK/);
  });

  test('outside every range, unrouted (AS 0) rows, and junk give null', () => {
    expect(lookupAsn(db, '203.0.113.9')).toBeNull();
    expect(
      lookupAsn(parseAsnTsv('1.0.0.0\t1.0.0.255\t0\tNone\tNot routed\n'), '1.0.0.1'),
    ).toBeNull();
    expect(lookupAsn(db, 'not-an-ip')).toBeNull();
  });

  test('ipToBigInt: v4, compressed v6, and invalid forms', () => {
    expect(ipToBigInt('0.0.1.2')).toEqual({ v6: false, n: 258n });
    expect(ipToBigInt('::1')).toEqual({ v6: true, n: 1n });
    expect(ipToBigInt('1::2::3')).toBeNull();
    expect(ipToBigInt('256.1.1.1')).toBeNull();
    expect(ipToBigInt('1:2:3')).toBeNull();
  });

  test('hosting collector: addresses with owners; unavailable until data loads', async () => {
    const c = hostingCollector(
      () => db,
      async () => ['8.8.8.8', '2606:4700:4700::1111'],
    );
    const out = await c.run('https://example.com/', AbortSignal.timeout(1_000));
    expect(out.sections.B).toEqual({
      status: 'ok',
      data: {
        addresses: [
          { ip: '8.8.8.8', asn: 15169, provider: 'GOOGLE - Google LLC', country: 'US' },
          {
            ip: '2606:4700:4700::1111',
            asn: 13335,
            provider: 'CLOUDFLARENET - Cloudflare, Inc.',
            country: 'US',
          },
        ],
        ipv6: true,
      },
    });
    await expect(
      hostingCollector(() => null).run('https://example.com/', AbortSignal.timeout(1_000)),
    ).rejects.toThrow(/not loaded/);
  });
});

describe('RDAP (recorded github.com)', () => {
  const rec = JSON.parse(read('rdap-github.com.json'));
  const fake =
    (asked: string[]): Fetch =>
    async (url) => {
      asked.push(url);
      if (url.endsWith('dns.json')) return { status: 200, json: rec.bootstrap };
      if (url.endsWith('/domain/github.com')) return { status: 200, json: rec.domain };
      return { status: 404, json: null };
    };
  beforeEach(resetBootstrap);

  test('registrar, created, expires and age', () => {
    const d = parseRdap('github.com', rec.domain, new Date('2026-12-13T00:00:00Z'));
    expect(d.registrar).toMatch(/MarkMonitor/i);
    expect(d.created).toMatch(/^2007-10-09/);
    expect(d.ageDays).toBeGreaterThan(6900);
    expect(d.expires).toBeTruthy();
  });

  test('www. is stripped; a subdomain falls back to its last two labels; bootstrap is cached', async () => {
    const asked: string[] = [];
    expect((await lookupDomain('www.github.com', fake(asked))).domain).toBe('github.com');
    expect((await lookupDomain('docs.github.com', fake(asked))).domain).toBe('github.com');
    expect(asked.filter((u) => u.endsWith('dns.json'))).toHaveLength(1);
  });

  test('a TLD without RDAP, or a domain RDAP does not know, fails the section', async () => {
    await expect(lookupDomain('example.zz', fake([]))).rejects.toThrow('no RDAP service for .zz');
    await expect(lookupDomain('nope.com', fake([]))).rejects.toThrow('domain not found');
    const out = await domainCollector(fake([])).run(
      'https://github.com/',
      AbortSignal.timeout(1_000),
    );
    expect(out.sections.M?.status).toBe('ok');
  });
});
