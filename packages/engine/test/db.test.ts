import { describe, expect, test } from 'vitest';
import { loadDb, slugify } from '../src/db.ts';
import { defaultDb, rawFingerprints } from '../src/fingerprints.ts';
import { match } from '../src/match.ts';
import type { RawTechnology } from '../src/types.ts';

const categories = { '1': { name: 'CMS', priority: 1 }, '27': { name: 'Programming languages' } };

describe('slugify', () => {
  test.each([
    ['WordPress', 'wordpress'],
    ['Node.js', 'node-js'],
    ['<model-viewer>', 'model-viewer'],
    ['Luigi’s Box', 'luigi-s-box'],
    ['|related| Natív Hirdetés Kft', 'related-nat-v-hirdet-s-kft'],
    ['C++', 'c'],
  ])('%s → %s', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });

  test('a name with no ASCII letters still gets a stable, non-empty slug', () => {
    expect(slugify('数字')).toBe('x-6570-5b57');
    expect(slugify('数字')).toBe(slugify('数字'));
  });
});

describe('loadDb', () => {
  test('compiles every field and lowercases header, cookie, meta and dns names', () => {
    const db = loadDb({
      categories,
      technologies: [
        {
          Example: {
            cats: [1],
            website: 'https://example.com',
            headers: { 'X-Powered-By': 'Example' },
            cookies: { SessionID: '' },
            meta: { Generator: ['^Example'] },
            js: { 'Example.Version': '' },
            dns: { TXT: 'example-verification' },
            dom: { '#app': { attributes: { 'data-v': '' } } },
            implies: ['PHP\\;confidence:50'],
          },
          PHP: { cats: [27] },
        },
      ],
    });
    const t = db.bySlug.get('example');
    expect(t?.headers[0]?.key).toBe('x-powered-by');
    expect(t?.cookies[0]?.key).toBe('sessionid');
    expect(t?.meta[0]?.key).toBe('generator');
    expect(t?.js[0]?.key).toBe('Example.Version'); // JS paths stay case-sensitive
    expect(t?.dns[0]?.key).toBe('txt');
    expect(t?.dom[0]).toMatchObject({ selector: '#app', exists: false });
    expect(t?.implies).toEqual([{ slug: 'php', name: 'PHP', confidence: 50 }]);
    expect(db.warnings).toEqual([]);
  });

  test('custom entries replace upstream entries with the same slug, whole', () => {
    const upstream: Record<string, RawTechnology> = { 'Foo CMS': { cats: [1], html: ['old'] } };
    const db = loadDb({
      categories,
      technologies: [upstream],
      custom: { 'foo cms': { cats: [1], meta: { generator: 'Foo' } } },
    });
    const t = db.bySlug.get('foo-cms');
    expect(t?.name).toBe('foo cms');
    expect(t?.html).toEqual([]); // not merged with upstream
    expect(t?.meta).toHaveLength(1);
  });

  test('duplicate slugs keep the first and warn', () => {
    const db = loadDb({
      categories,
      technologies: [{ FastSpring: { cats: [1] } }, { Fastspring: { cats: [1] } }],
    });
    expect(db.technologies.map((t) => t.name)).toEqual(['FastSpring']);
    expect(db.warnings).toEqual([
      'duplicate slug "fastspring": kept "FastSpring", skipped "Fastspring"',
    ]);
  });

  test('bad data is skipped with a warning, never thrown', () => {
    const db = loadDb({
      categories,
      technologies: [
        {
          Broken: {
            cats: [1],
            html: ['ok', 'bad(regex'],
            implies: ['Nope'],
            requires: 'Also Nope',
          },
        },
      ],
    });
    const t = db.bySlug.get('broken');
    expect(t?.html).toHaveLength(1);
    expect(t?.implies).toEqual([]);
    expect(t?.requires).toEqual([]);
    expect(db.warnings).toHaveLength(3);
  });

  test('a key written as a regex (cookie "SESS[a-f0-9]{32}") gets a key regex', () => {
    const db = loadDb({
      categories,
      technologies: [{ Drupal: { cats: [1], cookies: { 'SESS[a-f0-9]{32}': '' } } }],
    });
    expect(db.bySlug.get('drupal')?.cookies[0]?.keyRegex?.test(`sess${'a'.repeat(32)}`)).toBe(true);
  });

  test('a key with a leading (?i) still matches (WebSphere "(?i)ltpatoken")', () => {
    const db = loadDb({
      categories,
      technologies: [{ WebSphere: { cats: [1], cookies: { '(?i)ltpatoken': '' } } }],
    });
    expect(db.warnings).toEqual([]);
    expect(match({ url: '', cookies: { LtpaToken: 'x' } }, db)).toHaveLength(1);
  });

  test('technology names that clash with Object.prototype are safe', () => {
    // JSON.parse, not an object literal: in a literal, `__proto__:` would set the prototype instead of a key.
    const db = loadDb({
      categories,
      technologies: [JSON.parse('{"Constructor":{"cats":[1]},"__proto__":{"cats":[1]}}')],
    });
    expect(db.bySlug.get('constructor')?.name).toBe('Constructor');
    expect(db.technologies).toHaveLength(2);
  });

  test('technologies are sorted by slug, so iteration order is stable', () => {
    const db = loadDb({
      categories,
      technologies: [{ Zeta: { cats: [1] }, Alpha: { cats: [1] } }],
    });
    expect(db.technologies.map((t) => t.slug)).toEqual(['alpha', 'zeta']);
  });
});

describe('the pinned upstream fingerprints', () => {
  const db = defaultDb();

  test('load every technology', () => {
    const upstreamNames = rawFingerprints.technologies.flatMap((f) => Object.keys(f));
    const duplicates = db.warnings.filter((w) => w.startsWith('duplicate slug')).length;
    expect(db.technologies.length).toBe(upstreamNames.length - duplicates);
    expect(db.technologies.length).toBeGreaterThan(7000);
  });

  test('every upstream pattern compiles, or is listed in the warnings snapshot', () => {
    // A fingerprint update that adds a broken pattern changes this snapshot, so it shows up in review.
    expect(db.warnings).toMatchSnapshot();
  });

  test('pattern counts add up: compiled + reported invalid = everything written', () => {
    const fields = [
      'url',
      'html',
      'text',
      'css',
      'robots',
      'scripts',
      'scriptSrc',
      'xhr',
      'certIssuer',
    ] as const;
    const keyed = ['headers', 'cookies', 'meta', 'js', 'dns'] as const;
    const count = (v: unknown): number => (v === undefined ? 0 : Array.isArray(v) ? v.length : 1);
    let written = 0;
    let compiled = 0;
    // A custom entry replaces the upstream entry with its slug (D-036), so count it in its place.
    const custom = rawFingerprints.custom ?? {};
    const overridden = new Set(Object.keys(custom).map(slugify));
    for (const file of [...rawFingerprints.technologies, custom]) {
      for (const [name, raw] of Object.entries(file)) {
        if (file !== custom && overridden.has(slugify(name))) continue;
        const t = db.bySlug.get(slugify(name));
        if (!t || t.name !== name) continue; // a skipped duplicate
        for (const f of fields) {
          written += count(raw[f]);
          compiled += t[f].length;
        }
        for (const k of keyed) {
          for (const v of Object.values(raw[k] ?? {})) written += count(v);
          compiled += t[k].reduce((n, e) => n + e.patterns.length, 0);
        }
      }
    }
    const invalid = db.warnings.filter((w) => w.includes('invalid regex')).length;
    expect(compiled + invalid).toBe(written);
  });
});
