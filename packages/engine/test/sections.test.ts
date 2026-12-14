/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { defaultDb } from '../src/fingerprints.ts';
import { detect } from '../src/resolve.ts';
import {
  buildCdn,
  buildPerformance,
  buildPrivacy,
  buildSecurityHeaders,
  buildSeo,
  gradeFor,
} from '../src/sections/index.ts';
import type { Signals } from '../src/types.ts';

const fixture = (name: string): Signals =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.signals.json`, import.meta.url), 'utf8'));
const db = defaultDb();

describe('H: security headers', () => {
  test('the grade letter at every boundary', () => {
    expect([100, 90, 89, 75, 74, 60, 59, 45, 44, 25, 24, 0].map(gradeFor).join('')).toBe(
      'AABBCCDDEEFF',
    );
  });

  test('all strong headers → A with 100; none → F with 0', () => {
    const strong = buildSecurityHeaders({
      'strict-transport-security': 'max-age=63072000; includeSubDomains',
      'content-security-policy':
        "default-src 'self'; script-src 'self' 'nonce-abc' 'unsafe-inline'",
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'permissions-policy': 'camera=()',
    });
    expect([strong.grade, strong.score]).toEqual(['A', 100]);
    expect([buildSecurityHeaders({}).grade, buildSecurityHeaders({}).score]).toEqual(['F', 0]);
  });

  test('partial credit: short HSTS, weak CSP, unsafe-url referrer; frame-ancestors counts as framing', () => {
    const h = buildSecurityHeaders({
      'strict-transport-security': 'max-age=3600',
      'content-security-policy': "script-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      'referrer-policy': 'unsafe-url',
    });
    const points = Object.fromEntries(h.checks.map((c) => [c.header, c.points]));
    expect(points).toEqual({
      'strict-transport-security': 10,
      'content-security-policy': 10,
      'x-frame-options': 15,
      'x-content-type-options': 0,
      'referrer-policy': 0,
      'permissions-policy': 0,
    });
    expect([h.score, h.grade]).toEqual([35, 'E']);
  });

  test('real fixtures get a grade and every check explains itself', () => {
    for (const name of ['nextjs', 'wordpress', 'static']) {
      const h = buildSecurityHeaders(fixture(name).headers ?? {});
      expect(h.grade).toMatch(/^[A-F]$/);
      for (const c of h.checks) expect(c.note.length).toBeGreaterThan(0);
    }
  });
});

describe('I: SEO', () => {
  test('reads title, canonical, h1, hreflang, robots meta, OG/Twitter, JSON-LD (incl. @graph)', () => {
    const seo = buildSeo({
      html: `<html><head><title> A &amp; B </title><link rel="canonical" href="https://x.test/">
        <link rel="alternate" hreflang="de" href="/de"><link rel=alternate hreflang=en href=/en>
        <script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":["WebSite","Thing"]}]}</script>
        <script type="application/ld+json">{broken</script></head>
        <body><h1>Hello <b>world</b></h1><h1>Two</h1></body></html>`,
      meta: {
        description: ['Desc'],
        robots: ['noindex'],
        'og:title': ['OG'],
        'twitter:card': ['summary'],
      },
      robots: 'User-agent: *',
      sitemap: { url: 'https://x.test/sitemap.xml', found: true, urls: 3, index: false },
    });
    expect(seo).toEqual({
      title: 'A & B',
      description: 'Desc',
      canonical: 'https://x.test/',
      h1: ['Hello world', 'Two'],
      hreflang: ['de', 'en'],
      robotsMeta: 'noindex',
      openGraph: { 'og:title': 'OG' },
      twitter: { 'twitter:card': 'summary' },
      jsonLdTypes: ['Organization', 'Thing', 'WebSite'],
      robotsTxt: true,
      sitemap: { url: 'https://x.test/sitemap.xml', found: true, urls: 3, index: false },
    });
  });

  test('an empty page has nulls, not errors; a real fixture has a title', () => {
    expect(buildSeo({ html: '', meta: {} })).toMatchObject({
      title: null,
      canonical: null,
      h1: [],
      sitemap: null,
    });
    const wp = fixture('wordpress');
    expect(buildSeo({ html: wp.html ?? '', meta: wp.meta ?? {} }).title).toBeTruthy();
  });

  test('a hostile page of unclosed tags stays linear (was tens of seconds)', () => {
    const start = Date.now();
    for (const tag of ['<link', '<h1>', '<title>', '<script type="application/ld+json">'])
      buildSeo({ html: tag.repeat(100_000), meta: {} });
    expect(Date.now() - start).toBeLessThan(1000);
    expect(buildSeo({ html: '<h1>A</h1><h1>B <b>c</b></h1>', meta: {} }).h1).toEqual(['A', 'B c']);
  });
});

describe('J: performance', () => {
  test('third-party share, rounded; zero requests is 0', () => {
    expect(
      buildPerformance({ loadMs: 1200, bytes: 5, requests: 3, thirdPartyRequests: 1 })
        .thirdPartyShare,
    ).toBe(0.33);
    expect(
      buildPerformance({ loadMs: null, bytes: 0, requests: 0, thirdPartyRequests: 0 })
        .thirdPartyShare,
    ).toBe(0);
  });
});

describe('K: privacy, and C: CDN, from real detections', () => {
  test('woocommerce fixture: trackers found, tracking cookies listed', () => {
    const s = fixture('woocommerce');
    const k = buildPrivacy(detect(s, db), Object.keys(s.cookies ?? {}));
    expect(k.trackers.map((t) => t.slug)).toEqual(
      expect.arrayContaining(['google-analytics', 'facebook-pixel']),
    );
    expect(k.cookiesBeforeConsent).toEqual([...Object.keys(s.cookies ?? {})].sort());
  });

  test('tracking cookie names and consent managers', () => {
    const k = buildPrivacy(
      [
        {
          slug: 'onetrust',
          name: 'OneTrust',
          categories: ['Cookie compliance'],
          confidence: 100,
          evidence: [],
        },
      ],
      ['_ga', 'session', '_fbp', 'IDE'],
    );
    expect(k).toEqual({
      trackers: [],
      consentManager: ['OneTrust'],
      cookiesBeforeConsent: ['IDE', '_fbp', '_ga', 'session'],
      trackingCookiesBeforeConsent: ['IDE', '_fbp', '_ga'],
    });
  });

  test('CDN from detections and CNAME; WAF only for traffic-filtering security tech', () => {
    const c = buildCdn(
      [
        {
          slug: 'cloudflare',
          name: 'Cloudflare',
          categories: ['CDN'],
          confidence: 100,
          evidence: ['header server: "cloudflare"'],
        },
        {
          slug: 'cloudflare-bot-management',
          name: 'Cloudflare Bot Management',
          categories: ['Security'],
          confidence: 100,
          evidence: [],
        },
        {
          slug: 'recaptcha',
          name: 'reCAPTCHA',
          categories: ['Security'],
          confidence: 100,
          evidence: [],
        },
      ],
      ['d111.cloudfront.net', 'unrelated.example'],
    );
    expect(c.cdn).toEqual(['Amazon CloudFront', 'Cloudflare']);
    expect(c.waf).toEqual(['Cloudflare Bot Management']);
    expect(c.evidence).toContain('Amazon CloudFront: CNAME d111.cloudfront.net');
  });
});
