// Collectors replay DNS and TLS answers recorded from real sites (test/fixtures/*.json).
// LIVE=1 also runs a smoke test against real DNS and TLS (never in CI).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { type DnsQuery, lookupDns, withFallback } from '../src/collectors/dns.ts';
import { emailSetup } from '../src/collectors/email.ts';
import { dnsCollector, tlsCollector } from '../src/collectors/index.ts';
import { summarizeTls, type TlsInfo } from '../src/collectors/tls.ts';

type Recording = { recordedAt: string; answers: Record<string, unknown>; tls: TlsInfo };
const load = (host: string): Recording =>
  JSON.parse(readFileSync(new URL(`./fixtures/${host}.json`, import.meta.url), 'utf8'));
const replay =
  (r: Recording): DnsQuery =>
  async (name, type) => {
    const a = r.answers[`${name} ${type}`];
    if (a === undefined) throw Object.assign(new Error('not recorded'), { code: 'ENOTFOUND' });
    if (!Array.isArray(a)) throw Object.assign(new Error('dns error'), a);
    return a;
  };

describe('DNS and email (recorded github.com)', () => {
  const rec = load('github.com');

  test('records are normalized and sorted; missing or failed types are empty', async () => {
    const r = await lookupDns('github.com', replay(rec));
    expect(r.aaaa).toEqual([]);
    expect(r.mx).toEqual([{ exchange: 'github-com.mail.protection.outlook.com', priority: 0 }]);
    expect(r.caa).toContain('0 issue "letsencrypt.org"');
    expect(r.txt).toEqual([]); // this recording's TXT query really timed out (a large answer)
    expect(r.unanswered).toEqual(['TXT github.com']);
    expect(emailSetup(r)).toMatchObject({ spf: null, unknown: ['SPF'] }); // unknown, not "no SPF"
    expect(r.dmarc[0]).toMatch(/^v=DMARC1/i);
  });

  test('the collector fills D and E and feeds Signals.dns', async () => {
    const out = await dnsCollector(replay(rec)).run(
      'https://github.com/',
      AbortSignal.timeout(1_000),
    );
    expect(out.sections.D?.status).toBe('ok');
    const e = out.sections.E;
    expect(e?.status === 'ok' && e.data).toMatchObject({
      provider: 'Microsoft 365',
      dmarc: { policy: 'quarantine' },
    });
    expect(out.signals?.dns?.mx).toEqual(['github-com.mail.protection.outlook.com']);
  });

  test('www. hostnames read email records from the bare domain', async () => {
    const asked: string[] = [];
    await lookupDns('www.example.com', async (name, type) => {
      asked.push(`${name} ${type}`);
      return [];
    });
    expect(asked).toEqual(
      expect.arrayContaining(['www.example.com A', 'example.com MX', '_dmarc.example.com TXT']),
    );
  });

  test('every question failing makes the section unavailable; NXDOMAIN alone does not', async () => {
    const down: DnsQuery = async () =>
      Promise.reject(Object.assign(new Error('t'), { code: 'ETIMEOUT' }));
    await expect(lookupDns('example.com', down)).rejects.toThrow('DNS did not answer');
    const none: DnsQuery = async () =>
      Promise.reject(Object.assign(new Error('n'), { code: 'ENOTFOUND' }));
    expect((await lookupDns('example.com', none)).a).toEqual([]);
  });
});

describe('withFallback (GS-36)', () => {
  const fail =
    (code: string): DnsQuery =>
    async () =>
      Promise.reject(Object.assign(new Error(code), { code }));
  const answer: DnsQuery = async () => [['v=spf1 -all']];

  test('a timeout or SERVFAIL asks the backup resolver', async () => {
    expect(await withFallback(fail('ETIMEOUT'), answer)('example.com', 'TXT')).toEqual([
      ['v=spf1 -all'],
    ]);
    expect(await withFallback(fail('ESERVFAIL'), answer)('example.com', 'TXT')).toEqual([
      ['v=spf1 -all'],
    ]);
  });

  test('"no such record" is an answer: the backup is not asked', async () => {
    let asked = false;
    const backup: DnsQuery = async () => {
      asked = true;
      return [];
    };
    await expect(withFallback(fail('ENODATA'), backup)('example.com', 'TXT')).rejects.toThrow(
      'ENODATA',
    );
    expect(asked).toBe(false);
  });

  test('when both fail, the question lands in unanswered and DMARC/SPF become unknown', async () => {
    const q = withFallback(fail('ETIMEOUT'), fail('ETIMEOUT'));
    const onlyTxt: DnsQuery = async (name, type) => (type === 'TXT' ? q(name, type) : []);
    const r = await lookupDns('example.com', onlyTxt);
    expect(r.unanswered).toEqual(['TXT _dmarc.example.com', 'TXT example.com']);
    expect(emailSetup(r)).toMatchObject({ spf: null, dmarc: null, unknown: ['SPF', 'DMARC'] });
  });
});

describe('emailSetup', () => {
  test('provider from MX, SPF includes mapped to services, DMARC policy', () => {
    expect(
      emailSetup({
        mx: [{ exchange: 'aspmx.l.google.com' }],
        txt: [
          'google-site-verification=x',
          'v=spf1 include:_spf.google.com include:sendgrid.net include:x.example ~all',
        ],
        dmarc: ['v=DMARC1; p=quarantine; rua=mailto:d@example.com'],
      }),
    ).toEqual({
      unknown: [],
      provider: 'Google Workspace',
      spf: {
        record: 'v=spf1 include:_spf.google.com include:sendgrid.net include:x.example ~all',
        includes: [
          { domain: '_spf.google.com', service: 'Google Workspace' },
          { domain: 'sendgrid.net', service: 'SendGrid' },
          { domain: 'x.example' },
        ],
        all: '~all',
      },
      sendingServices: ['Google Workspace', 'SendGrid'],
      dmarc: { record: 'v=DMARC1; p=quarantine; rua=mailto:d@example.com', policy: 'quarantine' },
    });
  });

  test('no MX, no SPF, no DMARC', () => {
    expect(emailSetup({ mx: [], txt: ['hello'], dmarc: [] })).toEqual({
      unknown: [],
      provider: null,
      spf: null,
      sendingServices: [],
      dmarc: null,
    });
  });

  test('a DMARC record without a valid p= has policy null; "spf1x" is not SPF', () => {
    const r = emailSetup({ mx: [], txt: ['v=spf1x'], dmarc: ['v=DMARC1; p=maybe'] });
    expect(r.spf).toBeNull();
    expect(r.dmarc?.policy).toBeNull();
  });
});

describe('TLS (recorded certificates)', () => {
  test('summary: issuer organization, dates, days left, protocol, validity', () => {
    const rec = load('mozilla.org');
    const recorded = new Date(rec.recordedAt);
    const s = summarizeTls(rec.tls, recorded);
    expect(s).toMatchObject({ issuer: 'Google Trust Services', protocol: 'TLSv1.3', valid: true });
    expect(s.daysLeft).toBeGreaterThan(0);
    expect(s.validTo).toBe(new Date(rec.tls.cert.valid_to).toISOString());
  });

  test('an expired, unverified certificate is reported, not hidden', () => {
    const s = summarizeTls(
      {
        cert: {
          subject: { CN: 'old.example' },
          issuer: { CN: 'Tiny CA' },
          valid_from: 'Jan 1 00:00:00 2020 GMT',
          valid_to: 'Jan 1 00:00:00 2021 GMT',
        },
        protocol: 'TLSv1.2',
        authorized: false,
        authorizationError: 'CERT_HAS_EXPIRED',
      } as TlsInfo,
      new Date('2021-01-11T00:00:00Z'),
    );
    expect(s).toMatchObject({
      issuer: 'Tiny CA',
      daysLeft: -10,
      valid: false,
      error: 'CERT_HAS_EXPIRED',
    });
  });

  test('the TLS collector refuses a hostname that resolves to a private address', async () => {
    const c = tlsCollector(async () => ['127.0.0.1']);
    await expect(c.run('https://localtest.me/', AbortSignal.timeout(1_000))).rejects.toThrow(
      /non-public/,
    );
  });
});

describe.skipIf(!process.env.LIVE)('live smoke test (LIVE=1, not in CI)', () => {
  test('real DNS and TLS for github.com', async () => {
    const d = await dnsCollector().run('https://github.com/', AbortSignal.timeout(10_000));
    expect(d.sections.D?.status).toBe('ok');
    const g = await tlsCollector().run('https://github.com/', AbortSignal.timeout(10_000));
    expect(g.sections.G?.status).toBe('ok');
  }, 20_000);
});
