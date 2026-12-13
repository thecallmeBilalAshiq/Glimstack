import { describe, expect, test } from 'vitest';
import { loadDb } from '../src/db.ts';
import { defaultDb } from '../src/fingerprints.ts';
import type { Hit } from '../src/match.ts';
import { detect, groupByCategory, pickVersion, resolve } from '../src/resolve.ts';
import type { RawTechnologies, Signals } from '../src/types.ts';

const categories = {
  '1': { name: 'CMS', priority: 1 },
  '6': { name: 'Ecommerce', priority: 1 },
  '27': { name: 'Programming languages', priority: 5 },
  '5': { name: 'Widgets', priority: 9 },
};
const db = (technologies: RawTechnologies) => loadDb({ categories, technologies: [technologies] });
const hit = (slug: string, confidence = 100, version?: string): Hit =>
  version === undefined
    ? { slug, confidence, evidence: `seen ${slug}` }
    : { slug, confidence, version, evidence: `seen ${slug}` };
const slugs = (d: { slug: string }[]) => d.map((x) => x.slug);

describe('confidence', () => {
  test('adds up per technology and is capped at 100', () => {
    const d = db({ A: { cats: [1] } });
    expect(resolve([hit('a', 50)], d)[0]?.confidence).toBe(50);
    expect(resolve([hit('a', 50), hit('a', 30)], d)[0]?.confidence).toBe(80);
    expect(resolve([hit('a', 80), hit('a', 80)], d)[0]?.confidence).toBe(100);
  });

  test('confidence 0 alone is no detection, but its version counts once something else hits', () => {
    const d = db({ A: { cats: [1], implies: 'B\\;confidence:0' }, B: { cats: [1] } });
    expect(resolve([hit('a', 0, '1.0')], d)).toEqual([]);
    const out = resolve([hit('a', 0, '1.0'), hit('a', 50)], d);
    expect(out.map((x) => [x.slug, x.version])).toEqual([['a', '1.0']]);
  });
});

describe('implies', () => {
  test('expands chains recursively, with "implied by" evidence', () => {
    const d = db({
      WooCommerce: { cats: [6], implies: 'WordPress' },
      WordPress: { cats: [1], implies: ['PHP', 'MySQL'] },
      PHP: { cats: [27] },
      MySQL: { cats: [27] },
    });
    const out = resolve([hit('woocommerce')], d);
    expect(slugs(out)).toEqual(['mysql', 'php', 'woocommerce', 'wordpress']);
    expect(out.find((x) => x.slug === 'wordpress')?.evidence).toEqual(['implied by WooCommerce']);
    expect(out.find((x) => x.slug === 'php')?.evidence).toEqual(['implied by WordPress']);
  });

  test('cycles terminate', () => {
    const d = db({
      A: { cats: [1], implies: 'B' },
      B: { cats: [1], implies: 'C' },
      C: { cats: [1], implies: 'A' },
    });
    expect(slugs(resolve([hit('a')], d))).toEqual(['a', 'b', 'c']);
  });

  test('implied confidence is min(parent, implies tag), and a stronger path wins', () => {
    const d = db({
      A: { cats: [1], implies: 'PHP\\;confidence:50' },
      B: { cats: [1], implies: 'PHP' },
      PHP: { cats: [27] },
    });
    expect(resolve([hit('a', 100)], d).find((x) => x.slug === 'php')?.confidence).toBe(50);
    expect(
      resolve([hit('a', 100), hit('b', 80)], d).find((x) => x.slug === 'php')?.confidence,
    ).toBe(80);
  });

  test('an implies tag can carry a version', () => {
    const d = db({
      'Magento 2 Theme': { cats: [5], implies: 'Magento\\;version:2' },
      Magento: { cats: [6] },
    });
    expect(resolve([hit('magento-2-theme')], d).find((x) => x.slug === 'magento')?.version).toBe(
      '2',
    );
  });
});

describe('excludes', () => {
  test('removes the excluded technology', () => {
    const d = db({ Next: { cats: [1], excludes: 'Gatsby' }, Gatsby: { cats: [1] } });
    expect(slugs(resolve([hit('next'), hit('gatsby')], d))).toEqual(['next']);
  });

  test('when two exclude each other, the more confident one stays', () => {
    const d = db({ A: { cats: [1], excludes: 'B' }, B: { cats: [1], excludes: 'A' } });
    expect(slugs(resolve([hit('a', 50), hit('b', 100)], d))).toEqual(['b']);
    expect(slugs(resolve([hit('a', 100), hit('b', 50)], d))).toEqual(['a']);
  });

  test('what an excluded technology implied goes with it', () => {
    const d = db({
      A: { cats: [1], excludes: 'B' },
      B: { cats: [1], implies: 'C' },
      C: { cats: [27] },
    });
    expect(slugs(resolve([hit('a'), hit('b')], d))).toEqual(['a']);
  });
});

describe('requires and requiresCategory', () => {
  const d = db({
    WordPress: { cats: [1] },
    'Yoast SEO': { cats: [5], requires: 'WordPress' },
    'Shop Widget': { cats: [5], requiresCategory: 6 },
    Shopify: { cats: [6] },
  });

  test('requires: kept only when the required technology is present', () => {
    expect(slugs(resolve([hit('yoast-seo')], d))).toEqual([]);
    expect(slugs(resolve([hit('yoast-seo'), hit('wordpress')], d))).toEqual([
      'wordpress',
      'yoast-seo',
    ]);
  });

  test('requiresCategory: kept only when another technology in that category is present', () => {
    expect(slugs(resolve([hit('shop-widget')], d))).toEqual([]);
    expect(slugs(resolve([hit('shop-widget'), hit('shopify')], d))).toEqual([
      'shop-widget',
      'shopify',
    ]);
  });

  test('a requirement met only through implies counts', () => {
    const d2 = db({
      Woo: { cats: [6], implies: 'WordPress' },
      WordPress: { cats: [1] },
      Plugin: { cats: [5], requires: 'WordPress' },
    });
    expect(slugs(resolve([hit('woo'), hit('plugin')], d2))).toEqual(['plugin', 'woo', 'wordpress']);
  });
});

describe('version', () => {
  test('the most specific version wins', () => {
    expect(pickVersion(['6', '6.6.1', '6.6'])).toBe('6.6.1');
    expect(pickVersion(['1.9', '1.10'])).toBe('1.10');
    expect(pickVersion([])).toBeUndefined();
  });

  test('resolve uses it', () => {
    const d = db({ WordPress: { cats: [1] } });
    expect(
      resolve([hit('wordpress', 100, '6'), hit('wordpress', 100, '6.6.1')], d)[0]?.version,
    ).toBe('6.6.1');
  });
});

describe('detect()', () => {
  const real = defaultDb();
  const fields = [
    'html',
    'text',
    'css',
    'scripts',
    'scriptSrc',
    'headers',
    'cookies',
    'meta',
    'js',
    'dom',
    'xhr',
    'dns',
    'certIssuer',
    'robots',
  ] as const;
  // Error and link fields feed the common-errors analyzer, never fingerprints.
  const empty: Required<Omit<Signals, 'url' | 'consoleErrors' | 'failedRequests' | 'links'>> = {
    html: '',
    text: '',
    css: '',
    scripts: [],
    scriptSrc: [],
    headers: {},
    cookies: {},
    meta: {},
    js: {},
    dom: {},
    xhr: [],
    dns: {},
    certIssuer: '',
    robots: '',
  };

  test('returns [] for every subset of empty signal fields (all 2^14 shapes, small database)', () => {
    // One technology per field with an "exists" pattern: the strongest test that nothing matches on nothing.
    const small = db({
      Every: {
        cats: [1],
        url: '',
        html: '',
        text: '',
        css: '',
        scripts: '',
        scriptSrc: '',
        xhr: '',
        certIssuer: '',
        robots: '',
        headers: { server: '' },
        cookies: { sid: '' },
        meta: { generator: '' },
        js: { App: '' },
        dns: { TXT: '' },
        dom: '#app',
      },
    });
    for (let mask = 0; mask < 1 << fields.length; mask++) {
      const signals: Signals = { url: '' };
      fields.forEach((f, i) => {
        if (mask & (1 << i)) Object.assign(signals, { [f]: empty[f] });
      });
      expect(detect(signals, small)).toEqual([]);
    }
  });

  test('returns [] for each partial shape on the real database', () => {
    expect(detect({ url: '' }, real)).toEqual([]);
    for (const f of fields) expect(detect({ url: '', [f]: empty[f] }, real)).toEqual([]);
  });

  test('end to end on the real fingerprints: a WooCommerce shop', () => {
    const out = detect(
      {
        url: 'https://shop.example.com/',
        headers: { server: 'nginx/1.25.3', 'x-powered-by': 'PHP/8.2.12' },
        meta: { generator: ['WordPress 6.6.1', 'WooCommerce 9.1.2'] },
        scriptSrc: [
          'https://shop.example.com/wp-content/plugins/woocommerce/assets/js/frontend/cart.min.js?ver=9.1.2',
        ],
        js: { jQuery: 'function', 'jQuery.fn.jquery': '3.7.1' },
      },
      real,
    );
    const bySlug = new Map(out.map((d) => [d.slug, d]));
    expect(bySlug.get('wordpress')).toMatchObject({
      version: '6.6.1',
      categories: ['CMS', 'Blogs'],
    });
    expect(bySlug.get('woocommerce')?.version).toBe('9.1.2');
    expect(bySlug.get('php')?.version).toBe('8.2.12');
    expect(bySlug.get('nginx')?.version).toBe('1.25.3');
    expect(bySlug.get('jquery')?.version).toBe('3.7.1');
    expect(bySlug.get('mysql')?.evidence).toContain('implied by WordPress');
    for (const d of out) expect(d.evidence.length).toBeGreaterThan(0);
  });

  test('custom overrides fix upstream false positives (Marketo cookie, Amazon ads global)', () => {
    const noise = detect(
      { url: 'https://a.example/', cookies: { _mkto_trk: '' }, js: { amzn: 'x' } },
      real,
    );
    expect(slugs(noise)).not.toContain('pyscript');
    expect(slugs(noise)).not.toContain('amazon-webstore');
    const py = detect({ url: 'https://a.example/', dom: { 'py-script': {} } }, real);
    expect(slugs(py)).toEqual(expect.arrayContaining(['pyscript', 'python']));
  });

  test('groupByCategory orders groups by category priority', () => {
    const d = db({ Shopify: { cats: [6] }, Widget: { cats: [5] }, PHP: { cats: [27] } });
    const groups = groupByCategory(resolve([hit('shopify'), hit('widget'), hit('php')], d), d);
    expect(groups.map((g) => g.category)).toEqual([
      'Ecommerce',
      'Programming languages',
      'Widgets',
    ]);
  });
});
