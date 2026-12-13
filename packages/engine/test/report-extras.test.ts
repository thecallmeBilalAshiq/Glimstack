/// <reference types="node" />
// Sections F, L, N, J vitals (GS-26) and the common-errors analyzer (GS-32).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { defaultDb } from '../src/fingerprints.ts';
import { detect } from '../src/resolve.ts';
import {
  buildContact,
  buildPerformance,
  buildThirdParties,
  buildVerifiedServices,
  findErrors,
  rate,
  robotsBlocksAll,
  siteOf,
} from '../src/sections/index.ts';
import type { Signals } from '../src/types.ts';

const fixture = (name: string): Signals =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.signals.json`, import.meta.url), 'utf8'));
/** Fixtures predate `Signals.links`, so take the hrefs from the recorded HTML. */
const hrefs = (s: Signals) =>
  [...(s.html ?? '').matchAll(/href="([^"]+)"/g)].map(
    (m) => new URL((m[1] ?? '').replaceAll('&amp;', '&'), s.url).href,
  );

describe('F: verified services', () => {
  // TXT answers as recorded for a typical company domain.
  const txt = [
    'v=spf1 include:_spf.google.com include:sendgrid.net ~all',
    'google-site-verification=abc123',
    'facebook-domain-verification=xyz',
    'atlassian-domain-verification=AbC',
    'MS=ms12345678',
    'apple-domain-verification=q1w2',
    'some-random-note',
  ];
  test('our own list and the engine dns fingerprints; SPF includes and unknown records are not services', () => {
    const detections = detect({ url: 'https://example.com/', dns: { txt } }, defaultDb());
    const { services } = buildVerifiedServices(txt, detections);
    expect(services.map((s) => s.name)).toEqual([
      'Apple',
      'Atlassian Cloud',
      'Google Search Console',
      'Meta',
      'Microsoft 365',
    ]);
    expect(services.find((s) => s.name === 'Meta')?.record).toBe(
      'facebook-domain-verification=xyz',
    );
  });
  test('without detections only our list counts; duplicates collapse', () => {
    expect(
      buildVerifiedServices(['google-site-verification=a', 'google-site-verification=a'], []),
    ).toEqual({
      services: [{ name: 'Google Search Console', record: 'google-site-verification=a' }],
    });
    expect(buildVerifiedServices([], []).services).toEqual([]);
  });
});

describe('L: third parties', () => {
  test('siteOf: registrable domain, with the 2-letter ccTLD shortcut', () => {
    expect(['a.b.example.com', 'shop.example.co.uk', 'example.com.', 'x.io'].map(siteOf)).toEqual([
      'example.com',
      'example.co.uk',
      'example.com',
      'x.io',
    ]);
  });
  test('allbirds (Shopify fixture): own hosts dropped, known owners grouped, unknowns by domain', () => {
    const s = fixture('shopify');
    const l = buildThirdParties(s.url, s.xhr ?? []);
    const owner = (o: string) => l.owners.find((x) => x.owner === o)?.hosts;
    expect(l.owners[0]?.owner).toBe('Google'); // the most hosts
    expect(owner('Microsoft')).toContain('c.clarity.ms');
    expect(owner('Shopify')).toEqual([
      'cdn.shopify.com',
      'otlp-http-production.shopifysvc.com',
      'shop.app',
      'weareallbirds.myshopify.com',
    ]);
    expect(owner('getredo.com')).toHaveLength(3);
    const all = l.owners.flatMap((o) => o.hosts);
    expect(all).not.toContain('www.allbirds.com');
    expect(all).not.toContain('khmms.allbirds.com');
    expect(all).not.toContain('');
    expect(l.hosts).toBe(all.length);
  });
  test('a site that only talks to itself has no third parties', () => {
    const s = fixture('static');
    expect(buildThirdParties(s.url, s.xhr ?? [])).toEqual({ owners: [], hosts: 0 });
  });
});

describe('N: social and contact', () => {
  test('wordpress.org fixture: company profiles, no share links', () => {
    const s = fixture('wordpress');
    const c = buildContact(s.url, hrefs(s));
    expect(c.social.map((x) => x.network)).toEqual([
      'X',
      'Bluesky',
      'Threads',
      'Facebook',
      'Instagram',
      'LinkedIn',
      'TikTok',
      'YouTube',
    ]);
    expect(c.social).toContainEqual({
      network: 'LinkedIn',
      url: 'https://linkedin.com/company/wordpress',
    });
    expect(c.emails).toEqual([]);
  });
  test('allbirds fixture: the role mailbox on its own domain, once', () => {
    const s = fixture('shopify');
    expect(buildContact(s.url, hrefs(s)).emails).toEqual(['help@allbirds.com']);
  });
  test('people are never collected: personal mailboxes, other domains, LinkedIn /in/', () => {
    const c = buildContact('https://www.example.com/', [
      'mailto:jane.doe@example.com',
      'mailto:info@gmail.com',
      'mailto:Sales+web@Example.com?subject=Hi',
      'mailto:support@help.example.com,john@example.com',
      'https://www.linkedin.com/in/jane-doe',
      'https://www.linkedin.com/company/example/',
      'https://twitter.com/intent/tweet?text=x',
      'https://www.facebook.com/sharer/sharer.php?u=x',
      'https://www.facebook.com/',
      'https://www.youtube.com/watch?v=1',
      'https://x.com/example#top',
      'https://x.com/example',
    ]);
    expect(c.emails).toEqual(['sales+web@example.com', 'support@help.example.com']);
    expect(c.social).toEqual([
      { network: 'LinkedIn', url: 'https://linkedin.com/company/example' },
      { network: 'X', url: 'https://x.com/example' },
    ]);
  });
  test('phones only from tel: links, normalized, 7–15 digits, at most 3', () => {
    const c = buildContact('https://example.com/', [
      'tel:+1%20(415)%20555-0100',
      'tel:+14155550100',
      'tel:123',
      'tel:020 7946 0000',
      'tel:+44 20 7946 0001',
      'tel:+44 20 7946 0002',
      'javascript:alert(1)',
      'not a url',
    ]);
    expect(c.phones).toEqual(['+14155550100', '02079460000', '+442079460001']);
  });
});

describe('J: Core Web Vitals', () => {
  test('ratings at the published thresholds', () => {
    expect([rate('lcp', 2500), rate('lcp', 2501), rate('lcp', 4001)]).toEqual([
      'good',
      'needs improvement',
      'poor',
    ]);
    expect([rate('cls', 0.1), rate('cls', 0.25), rate('inp', 501)]).toEqual([
      'good',
      'needs improvement',
      'poor',
    ]);
  });
  test('vitals are rated; no vitals stays null', () => {
    const t = { loadMs: 1, bytes: 1, requests: 1, thirdPartyRequests: 0 };
    expect(buildPerformance(t).vitals).toBeNull();
    const p = buildPerformance(t, { score: 91, field: null, lab: { lcp: 1800, cls: 0.3 } });
    expect(p.vitals).toEqual({
      score: 91,
      field: null,
      lab: { lcp: { value: 1800, rating: 'good' }, cls: { value: 0.3, rating: 'poor' } },
    });
  });
});

describe('S: common errors', () => {
  const base = { url: 'https://example.com/' };
  test('robotsBlocksAll: only Disallow: / for *', () => {
    expect(robotsBlocksAll('User-agent: *\nDisallow: /')).toBe(true);
    expect(robotsBlocksAll('User-agent: *\nDisallow: /\nAllow: /')).toBe(false);
    expect(robotsBlocksAll('User-agent: *\nDisallow: /admin')).toBe(false);
    expect(robotsBlocksAll('User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow:')).toBe(
      false,
    );
    expect(robotsBlocksAll('User-agent: Foo\nUser-agent: *\nDisallow: / # all')).toBe(true);
    expect(robotsBlocksAll('')).toBe(false);
  });

  test('each error type is classified and gets a tip; framework tips win over the default', () => {
    const errors = findErrors({
      signals: {
        ...base,
        consoleErrors: [
          'Uncaught TypeError: x is undefined (https://example.com/app.js:3)',
          'Uncaught TypeError: x is undefined (https://example.com/app.js:3)', // repeats once
          'Error: Minified React error #418; visit https://react.dev/errors/418',
          "Mixed Content: The page at 'https://example.com/' was loaded over HTTPS, but requested an insecure image 'http://example.com/a.png'.",
        ],
        failedRequests: [{ url: 'https://example.com/img/logo.png', status: 404, type: 'image' }],
        robots: 'User-agent: *\nDisallow: /',
      },
      detections: [
        { slug: 'next-js', name: 'Next.js', categories: [], confidence: 100, evidence: [] },
      ],
      timings: {
        loadMs: 7200,
        bytes: 6 * 1024 * 1024,
        requests: 1,
        thirdPartyRequests: 0,
        redirects: 3,
      },
      seo: {
        title: null,
        sitemap: { url: 'https://example.com/sitemap.xml', found: false, urls: 0, index: false },
      } as never,
      brokenLinks: [{ url: 'https://example.com/old', status: 404 }],
      linksChecked: 12,
      a11y: [{ id: 'image-alt', help: 'Images must have alternate text', nodes: 12 }],
    });
    const by = Object.fromEntries(errors.map((e) => [e.type, e]));
    expect(Object.keys(by).sort()).toEqual([
      'accessibility',
      'broken-link',
      'failed-request',
      'framework-warning',
      'js-error',
      'mixed-content',
      'redirect-chain',
      'seo-blocked',
      'seo-no-sitemap',
      'seo-no-title',
      'slow-page',
    ]);
    for (const e of errors) expect(e.tip.length).toBeGreaterThan(20);
    expect(by['js-error']?.count).toBe(1);
    expect(by['framework-warning']?.title).toBe('1 React warning');
    expect(by['framework-warning']?.tip).toMatch(/hydration/);
    expect(by['slow-page']?.tip).toMatch(/next\/image/);
    expect(by['slow-page']?.items).toEqual(['Loads in 7.2 s', 'Weighs 6.0 MB']);
    expect(by['failed-request']?.items).toEqual(['404 https://example.com/img/logo.png']);
    expect(by['broken-link']?.title).toBe('1 broken link (of 12 checked)');
    expect(by.accessibility).toMatchObject({ count: 12, tip: expect.stringMatching(/alt/) });
    expect(by['redirect-chain']?.count).toBe(3);
  });

  test('a clean page has no errors; a framework without its own tip gets the default', () => {
    expect(
      findErrors({
        signals: {
          ...base,
          consoleErrors: [],
          failedRequests: [],
          robots: 'User-agent: *\nAllow: /',
        },
        detections: [],
        timings: { loadMs: 900, bytes: 100_000, requests: 5, thirdPartyRequests: 1, redirects: 1 },
        seo: { title: 'Home', sitemap: { url: 'x', found: true, urls: 3, index: false } } as never,
      }),
    ).toEqual([]);
    const [e] = findErrors({
      signals: { ...base, consoleErrors: ['boom'] },
      detections: [
        { slug: 'drupal', name: 'Drupal', categories: [], confidence: 100, evidence: [] },
      ],
    });
    expect(e?.tip).toMatch(/browser console/);
  });

  test('real fixtures: every finding has a tip, and items stay capped', () => {
    for (const name of ['nextjs', 'shopify', 'wordpress']) {
      const s = fixture(name);
      const errors = findErrors({
        signals: { ...s, consoleErrors: Array.from({ length: 30 }, (_, i) => `err ${i}`) },
        detections: detect(s, defaultDb()),
      });
      expect(errors[0]?.items).toHaveLength(10);
      expect(errors[0]?.count).toBe(30);
      for (const e of errors) expect(e.tip).toBeTruthy();
    }
  });
});
