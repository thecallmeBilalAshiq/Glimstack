import { describe, expect, test } from 'vitest';
import { gradeReport, olderThan } from '../src/analyzers/grade.ts';
import config from '../src/analyzers/grade-config.json' with { type: 'json' };
import { withholdCritical } from '../src/analyzers/security.ts';
import type { Report } from '../src/report.ts';

const report = (sections: Report['sections']): Report => ({
  reportVersion: 1,
  url: 'https://example.com/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '',
  finishedAt: '',
  sections,
});
const ok = <T>(data: T) => ({ status: 'ok' as const, data });
const sub = (r: Report, id: string) => gradeReport(r).subScores.find((s) => s.id === id);
const perfect = {
  A: ok([]),
  G: ok({ daysLeft: 60 }),
  I: ok({
    title: 't',
    description: 'd',
    h1: ['h'],
    canonical: 'https://example.com/',
    robotsMeta: null,
    robotsTxt: true,
    sitemap: { found: true },
    openGraph: { 'og:title': 't' },
    jsonLdTypes: ['Organization'],
  }),
  J: ok({ loadMs: 900, bytes: 400_000, requests: 20, thirdPartyShare: 0.1, vitals: null }),
  K: ok({ trackers: [], consentManager: [], trackingCookiesBeforeConsent: [] }),
  R: ok({ findings: [], libraries: { status: 'ok', checked: 0 } }),
};

test('weights come from config and add up to 100 (PLAN §23)', () => {
  expect(config.weights).toEqual({
    security: 30,
    performance: 20,
    seo: 20,
    privacy: 15,
    freshness: 15,
  });
});

test('the letter at every boundary (same scale as section H)', () => {
  // Only H measured: security falls back to H's score, so the grade equals it.
  const letter = (score: number) =>
    gradeReport(report({ H: ok({ score, grade: 'X', checks: [] }) })).letter;
  expect([100, 90, 89, 75, 74, 60, 59, 45, 44, 25, 24, 0].map(letter).join('')).toBe(
    'AABBCCDDEEFF',
  );
});

test('a clean site gets A with 100 and a clean reason per sub-score', () => {
  const g = gradeReport(report(perfect));
  expect([g.letter, g.score, g.note]).toEqual(['A', 100, undefined]);
  expect(g.subScores.map((s) => s.reasons[0])).toEqual([
    'No issues found by the passive checks',
    'Fast, light page',
    'Every SEO basic is in place',
    'No trackers found',
    'No outdated or vulnerable libraries found',
  ]);
});

test('missing sub-scores are weighted out, and the note says so', () => {
  const g = gradeReport(
    report({ ...perfect, J: { status: 'unavailable', reason: 'x' }, R: undefined, K: undefined }),
  );
  expect(g.score).toBe(100);
  expect(g.note).toBe(
    'Security, Performance, Privacy not measured, so the grade weighs the other sub-scores',
  );
  // SEO 20 at 50, freshness 15 at 100 → (1000 + 1500) / 35 = 71.4
  const seoHalf = gradeReport(
    report({
      A: ok([]),
      I: ok({
        ...perfect.I.data,
        title: null,
        description: null,
        canonical: null,
        robotsTxt: false,
      }),
    }),
  );
  expect([seoHalf.subScores[2]?.score, seoHalf.score, seoHalf.letter]).toEqual([50, 71, 'C']);
});

test('nothing measured → no letter', () => {
  const g = gradeReport(report({ A: { status: 'blocked', reason: 'bot challenge' } }));
  expect([g.letter, g.score, g.note]).toEqual([null, null, 'Not enough data to grade this site']);
  expect(g.subScores.every((s) => s.reasons[0] === 'Not measured in this scan')).toBe(true);
});

describe('sub-scores', () => {
  test('security: penalty per severity; withheld criticals still count', () => {
    const r = report({
      R: ok({
        findings: [
          { check: 'header', severity: 'medium', title: 'x' },
          { check: 'header', severity: 'medium', title: 'y' },
          { check: 'sri', severity: 'low', title: 'z' },
          { check: 'secret', severity: 'info', title: 'public key' },
        ],
        withheldCritical: 1,
        libraries: { status: 'ok', checked: 1 },
      }),
    });
    expect(sub(r, 'security')).toMatchObject({
      score: 100 - 40 - 16 - 3,
      reasons: ['1 critical issue (−40)', '2 medium issues (−16)', '1 low issue (−3)'],
    });
    const worst = report({ R: ok({ findings: [], withheldCritical: 5 }) });
    expect(sub(worst, 'security')?.score).toBe(0);
  });

  test('performance: PageSpeed score wins; else bands with half and full penalties', () => {
    expect(
      sub(report({ J: ok({ ...perfect.J.data, vitals: { score: 63 } }) }), 'performance'),
    ).toMatchObject({
      score: 63,
      reasons: ['PageSpeed performance score 63'],
    });
    const slow = report({
      J: ok({ loadMs: 7000, bytes: 2_000_000, requests: 151, thirdPartyShare: 0.45, vitals: null }),
    });
    expect(sub(slow, 'performance')).toMatchObject({
      score: 100 - 40 - 12.5 - 20 - 7.5,
      reasons: [
        'Load time 7.0 s (−40)',
        'Page weight 2.0 MB (−12.5)',
        '151 requests (−20)',
        '45% of requests go to third parties (−7.5)',
      ],
    });
    expect(
      sub(report({ J: ok({ loadMs: null, bytes: 0, requests: 1 }) }), 'performance')?.score,
    ).toBe(100);
  });

  test('seo: every missing basic costs points; several H1s cost less than none', () => {
    const r = report({ I: ok({ h1: ['a', 'b'], robotsMeta: 'noindex, nofollow', openGraph: {} }) });
    expect(sub(r, 'seo')).toMatchObject({ score: 10 });
    expect(sub(r, 'seo')?.reasons).toContain('2 H1 headings (one is best) (−5)');
    expect(sub(r, 'seo')?.reasons).toContain('The page asks search engines not to index it (−15)');
    expect(sub(report({ I: ok({ ...perfect.I.data, h1: [] }) }), 'seo')?.reasons).toEqual([
      'No H1 heading (−15)',
    ]);
  });

  test('privacy: trackers, cookies before consent (both capped), no banner', () => {
    const tracker = { slug: 'ga', name: 'GA', categories: ['Analytics'] };
    const many = report({
      K: ok({
        trackers: Array(8).fill(tracker),
        consentManager: [],
        trackingCookiesBeforeConsent: ['_ga', '_gid', '_fbp', '_gcl_au', '_hjid'],
      }),
    });
    expect(sub(many, 'privacy')).toMatchObject({
      score: 100 - 30 - 40 - 15,
      reasons: [
        '8 trackers (−30)',
        '5 tracking cookies set before consent (−40)',
        'Trackers but no consent banner (−15)',
      ],
    });
    const banner = report({
      K: ok({
        trackers: [tracker],
        consentManager: ['OneTrust'],
        trackingCookiesBeforeConsent: [],
      }),
    });
    expect(sub(banner, 'privacy')).toMatchObject({ score: 95, reasons: ['1 tracker (−5)'] });
  });

  test('freshness: outdated and end-of-life libraries, vulnerable libraries, certificate', () => {
    const d = (slug: string, name: string, version: string | null) => ({ slug, name, version });
    const r = report({
      A: ok([
        d('jquery', 'jQuery', '1.12.4'),
        d('jquery', 'jQuery', '3.7.1'), // current: no penalty
        d('angularjs', 'AngularJS', null),
        d('php', 'PHP', '8.1.2'),
        d('react', 'React', null), // no version: unknown, not outdated
      ]),
      R: ok({
        findings: [
          {
            check: 'vulnerable-library',
            severity: 'medium',
            title: 'jQuery 1.12.4: XSS in htmlPrefilter',
          },
          {
            check: 'vulnerable-library',
            severity: 'medium',
            title: 'jQuery 1.12.4: Prototype pollution',
          },
        ],
        libraries: { status: 'ok', checked: 3 },
      }),
      G: ok({ daysLeft: 5 }),
    });
    expect(sub(r, 'freshness')).toMatchObject({
      score: 100 - 30 - 15 - 15,
      reasons: [
        'Outdated: jQuery 1.12.4, AngularJS, PHP 8.1.2 (−30)',
        'Known vulnerabilities in jQuery 1.12.4 (−15)',
        'Certificate expires in 5 days (−15)',
      ],
    });
    const expired = report({
      A: ok([]),
      R: ok({ findings: [], libraries: { status: 'unavailable', reason: 'OSV down' } }),
      G: ok({ daysLeft: -1 }),
    });
    expect(sub(expired, 'freshness')).toMatchObject({
      score: 60,
      reasons: ['The vulnerable-library check was unavailable', 'Certificate expired (−40)'],
    });
    expect(sub(report({ G: ok({ daysLeft: 1 }) }), 'freshness')?.score).toBeNull(); // needs A
  });

  test('a critical vulnerable library is counted, never named: the stored grade is public', () => {
    const full = report({
      A: ok([]),
      R: ok({
        findings: [
          { check: 'vulnerable-library', severity: 'critical', title: 'Lodash 4.17.0: RCE' },
          { check: 'vulnerable-library', severity: 'medium', title: 'jQuery 1.12.4: XSS' },
        ],
        libraries: { status: 'ok', checked: 2 },
      }),
    });
    full.grade = gradeReport(full); // as the scanner stores it
    expect(sub(full, 'freshness')?.reasons).toContain(
      'Known vulnerabilities in jQuery 1.12.4, 1 library with a critical issue (details for verified owners) (−30)',
    );
    expect(JSON.stringify(withholdCritical(full))).not.toMatch(/lodash/i);
  });
});

test('olderThan compares numeric parts and gives up on non-numbers', () => {
  expect(olderThan('8.1.2', '8.2')).toBe(true);
  expect(olderThan('8.2', '8.2')).toBe(false);
  expect(olderThan('10', '8.2')).toBe(false);
  expect(olderThan('2', '3')).toBe(true);
  expect(olderThan('3', '1.13')).toBe(false);
  expect(olderThan('1.12', '1.13')).toBe(true);
  expect(olderThan('beta', '3')).toBe(false);
});

test('garbage section data never throws', () => {
  const g = gradeReport(
    report({ R: ok('x'), J: ok(null), I: ok([]), K: ok({ trackers: 'x' }), A: ok({}) } as never),
  );
  expect(g.letter).toBeDefined();
});
