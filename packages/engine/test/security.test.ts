/// <reference types="node" />
// Section R passive checks (GS-29). Planted keys are built at runtime, so no token-shaped string sits
// in the repo (GitHub push protection, CLAUDE.md).
import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
  type Finding,
  findSecrets,
  mixedContent,
  passiveFindings,
  type Security,
  scriptsWithoutSri,
  sourceMapRefs,
  weakCookies,
  withholdCritical,
} from '../src/analyzers/security.ts';
import type { Report } from '../src/report.ts';
import { buildSecurityHeaders } from '../src/sections/security-headers.ts';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const jwt = (payload: object) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2lnbmF0dXJlLXNpZ25hdHVyZQ`;

const FAKE = {
  stripe: `sk_${'live'}_${'4eC39HqLyjWDarjtT1zdp7dc'}1a2b`,
  aws: `AKIA${'IOSFODNN7EXAMPLE'}`,
  github: `ghp_${'a'.repeat(36)}`,
  slack: `xoxb-${'1234567890-abcdef'}`,
  sendgrid: `SG.${'b'.repeat(22)}.${'c'.repeat(43)}`,
  privateKey: `-----BEGIN RSA PRIVATE KEY-----\\nMIIEow${'d'.repeat(60)}\\n-----END RSA PRIVATE KEY-----`,
  serviceRole: jwt({ iss: 'supabase', ref: 'abcdefghij', role: 'service_role' }),
  anon: jwt({ iss: 'supabase', ref: 'abcdefghij', role: 'anon' }),
  session: jwt({ sub: 'user-1', role: 'authenticated' }),
  publishable: `pk_${'live'}_${'e'.repeat(24)}`,
  google: `AIza${'f'.repeat(35)}`,
};

describe('findSecrets', () => {
  const all = Object.values(FAKE).join(' ; ');
  const found = findSecrets([{ where: 'inline script', text: all }], sha);
  const by = (title: string) => found.find((f) => f.title.startsWith(title)) as Finding;

  test('secret keys are critical, public-by-design keys info, other JWTs ignored', () => {
    expect(found.filter((f) => f.severity === 'critical').map((f) => f.title)).toEqual([
      'Stripe secret key',
      'AWS access key',
      'GitHub token',
      'Slack token',
      'SendGrid API key',
      'Private key',
      'Supabase service_role key',
    ]);
    expect(found.filter((f) => f.severity === 'info').map((f) => f.title.split(' (')[0])).toEqual([
      'Supabase anon key',
      'Stripe publishable key',
      'Google / Firebase API key',
    ]);
  });

  test('masked keeps the prefix and last 4; the hash is of the raw value; no raw value anywhere', () => {
    expect(by('Stripe secret').masked).toBe('sk_live_••••1a2b');
    expect(by('Stripe secret').hash).toBe(sha(FAKE.stripe));
    expect(by('AWS').masked).toBe('AKIA••••MPLE');
    expect(by('Private key').masked).toBe('-----BEGIN RSA PRIVATE KEY-----••••');
    const json = JSON.stringify(found);
    for (const raw of Object.values(FAKE)) expect(json).not.toContain(raw);
  });

  test('one finding per secret, listing every place it was seen', () => {
    const twice = findSecrets(
      [
        { where: 'inline script', text: FAKE.aws },
        { where: 'https://example.com/app.js', text: `x=${FAKE.aws};y=${FAKE.aws}` },
      ],
      sha,
    );
    expect(twice).toHaveLength(1);
    expect(twice[0]?.details).toEqual(['inline script', 'https://example.com/app.js']);
  });

  test('near misses are not secrets', () => {
    const text = `sk_test_${'a'.repeat(24)} AKIA123 not${'AKIA'}IOSFODNN7EXAMPLEX ghp_short`;
    expect(findSecrets([{ where: 'x', text }], sha)).toEqual([]);
  });
});

describe('page checks', () => {
  const html = `<html><head>
    <link rel="stylesheet" href="http://cdn.example.net/a.css"><link rel="canonical" href="http://example.com/">
    <script src="https://code.jquery.com/jquery-1.12.4.min.js"></script>
    <script src="https://cdn.example.net/lib.js" integrity="sha384-x" crossorigin></script>
    <script src="/app.js"></script><script src="https://static.example.com/b.js"></script>
    <script src="https://www.googletagmanager.com/gtag/js?id=G-1&amp;cx=c" integrity="sha384-y"></script>
    </head><body><img src='http://example.com/logo.png'><a href="http://other.org/">x</a>
    <iframe src=http://video.example.org/embed></iframe></body></html>`;

  test('mixed content: loaded http:// files only, and only on https pages', () => {
    expect(mixedContent('https://example.com/', html)).toEqual([
      'http://cdn.example.net/a.css',
      'http://example.com/logo.png',
      'http://video.example.org/embed',
    ]);
    expect(mixedContent('http://example.com/', html)).toEqual([]);
    expect(
      mixedContent('https://example.com/', '<img src="http://a.com/x.png?a=1&amp;b=2">'),
    ).toEqual(['http://a.com/x.png?a=1&b=2']);
  });

  test('SRI: third-party scripts without integrity; same-site and subdomains are fine', () => {
    expect(scriptsWithoutSri('https://www.example.com/', html)).toEqual([
      'https://code.jquery.com/jquery-1.12.4.min.js',
    ]);
    const relative =
      '<script src="//cdn.other.net/a.js"></script><script src="//www.example.com/b.js">';
    expect(scriptsWithoutSri('https://www.example.com/', relative)).toEqual([
      '//cdn.other.net/a.js',
    ]);
  });

  test('cookies: missing flags by name; Secure only matters on https', () => {
    const sc = 'sid=abc; Path=/; HttpOnly\ntheme=dark; Secure; HttpOnly; SameSite=Lax\nx=1; secure';
    expect(weakCookies(sc, true)).toEqual([
      { name: 'sid', missing: ['Secure', 'SameSite'] },
      { name: 'x', missing: ['HttpOnly', 'SameSite'] },
    ]);
    expect(weakCookies('sid=abc; HttpOnly; SameSite=Strict', false)).toEqual([]);
    expect(weakCookies(undefined, true)).toEqual([]);
  });

  test('source map references, except inline data: maps', () => {
    expect(sourceMapRefs('a()\n//# sourceMappingURL=app.js.map')).toEqual(['app.js.map']);
    expect(sourceMapRefs('/*# sourceMappingURL=data:application/json;base64,e30= */')).toEqual([]);
  });
});

describe('passiveFindings', () => {
  test('every passive §25 check, most severe first', () => {
    const findings = passiveFindings({
      url: 'https://example.com/',
      headers: {
        server: 'Apache/2.4.29 (Ubuntu)',
        'x-powered-by': 'PHP/7.2.1',
        'set-cookie': 'sid=abc; Path=/',
      },
      html: '<script src="https://cdn.other.net/x.js"></script><img src="http://example.com/a.png">',
      sources: [{ where: 'inline script', text: `k="${FAKE.stripe}";g="${FAKE.google}"` }],
      hash: sha,
      securityHeaders: buildSecurityHeaders({}),
      email: { spf: null, dmarc: { policy: 'none' } },
      certDaysLeft: 5,
      httpsRedirect: false,
      publicSourceMaps: ['https://example.com/app.js.map'],
    });
    expect(new Set(findings.map((f) => f.check))).toEqual(
      new Set([
        'secret',
        'header',
        'cookie',
        'mixed-content',
        'https-redirect',
        'certificate',
        'email-spoofing',
        'source-map',
        'sri',
        'version-leak',
      ]),
    );
    expect(findings[0]?.severity).toBe('critical');
    expect(findings.at(-1)?.severity).toBe('info');
    const sev = (check: string) => findings.filter((f) => f.check === check).map((f) => f.severity);
    expect(sev('header')).toEqual(['medium', 'medium', 'low', 'low', 'low', 'low']);
    expect(sev('cookie')).toEqual(['medium']);
    expect(findings.find((f) => f.check === 'email-spoofing')?.details).toEqual([
      'No SPF record',
      'DMARC policy is p=none',
    ]);
    expect(findings.find((f) => f.check === 'certificate')?.title).toBe(
      'Certificate expires in 5 days',
    );
  });

  test('a clean, well-configured page has no findings', () => {
    expect(
      passiveFindings({
        url: 'https://example.com/',
        headers: { server: 'nginx' },
        sources: [{ where: 'inline script', text: 'console.log(1)' }],
        hash: sha,
        email: { spf: { record: 'v=spf1 -all' }, dmarc: { policy: 'reject' } },
        certDaysLeft: 60,
        httpsRedirect: true,
      }),
    ).toEqual([]);
    expect(
      passiveFindings({ url: 'https://example.com/', sources: [], hash: sha, certDaysLeft: -2 })[0]
        ?.title,
    ).toBe('Certificate has expired');
  });
});

describe('withholdCritical', () => {
  const data: Security = {
    findings: [
      {
        check: 'secret',
        severity: 'critical',
        title: 'AWS access key',
        masked: 'AKIA••••',
        hash: 'h',
      },
      { check: 'sri', severity: 'low', title: 'no SRI' },
    ],
    libraries: { status: 'ok', checked: 0 },
  };
  const report = { sections: { R: { status: 'ok', data } } } as unknown as Report;

  test('critical findings become a count; others stay', () => {
    const r = withholdCritical(report).sections.R as { data: Security };
    expect(r.data.withheldCritical).toBe(1);
    expect(r.data.findings.map((f) => f.severity)).toEqual(['low']);
    expect(JSON.stringify(r)).not.toContain('AKIA');
  });

  test('shown when the rule allows it; reports without R or criticals are untouched', () => {
    expect(withholdCritical(report, true)).toBe(report);
    const none = { sections: {} } as Report;
    expect(withholdCritical(none)).toBe(none);
  });
});

test('tag scans stay linear on a hostile page of unclosed tags (was tens of seconds)', () => {
  const start = Date.now();
  mixedContent('https://a.com/', '<img'.repeat(200_000));
  scriptsWithoutSri('https://a.com/', '<script'.repeat(200_000));
  expect(Date.now() - start).toBeLessThan(1000);
});
