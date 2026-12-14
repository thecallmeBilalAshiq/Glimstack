import { describe, expect, test } from 'vitest';
import { loadDb } from '../src/db.ts';
import { CAPS, getProbes, match, prepare, quote } from '../src/match.ts';
import type { RawTechnology, Signals } from '../src/types.ts';

/** A one-technology database, so each test shows exactly which field matched. */
function dbWith(raw: RawTechnology) {
  return loadDb({
    categories: { '1': { name: 'Test' } },
    technologies: [{ Tech: { cats: [1], ...raw } }],
  });
}

function run(raw: RawTechnology, signals: Omit<Signals, 'url'> & { url?: string }) {
  return match({ url: '', ...signals }, dbWith(raw));
}

describe('one matcher per field', () => {
  test('url', () => {
    expect(
      run({ url: '^https://[^/]+\\.myshopify\\.com' }, { url: 'https://shop.myshopify.com/' }),
    ).toEqual([{ slug: 'tech', confidence: 100, evidence: 'url: "https://shop.myshopify.com"' }]);
  });

  test('html', () => {
    expect(
      run({ html: '<div id="__nuxt"' }, { html: '<body><div id="__nuxt"></div>' })[0]?.evidence,
    ).toBe('html: "<div id=\\"__nuxt\\""');
  });

  test('text', () => {
    expect(run({ text: 'powered by acme' }, { text: 'Site Powered by Acme' })).toHaveLength(1);
  });

  test('css', () => {
    expect(run({ css: '\\.ant-btn' }, { css: '.ant-btn{color:red}' })).toHaveLength(1);
  });

  test('scripts (inline bodies)', () => {
    expect(run({ scripts: 'gtag\\(' }, { scripts: ['window.x=1', "gtag('js')"] })).toHaveLength(1);
  });

  test('scriptSrc, with version', () => {
    const [hit] = run(
      { scriptSrc: 'jquery[.-]([\\d.]+)(?:\\.min)?\\.js\\;version:\\1' },
      { scriptSrc: ['https://cdn.example.com/jquery-3.7.1.min.js'] },
    );
    expect(hit).toMatchObject({ version: '3.7.1', evidence: 'script src: "jquery-3.7.1.min.js"' });
  });

  test('meta, name matched case-insensitively', () => {
    const [hit] = run(
      { meta: { Generator: '^WordPress ?([\\d.]+)?\\;version:\\1' } },
      { meta: { generator: ['WordPress 6.6.1'] } },
    );
    expect(hit).toMatchObject({ version: '6.6.1', evidence: 'meta generator: "WordPress 6.6.1"' });
  });

  test('headers, name matched case-insensitively', () => {
    const [hit] = run(
      { headers: { 'X-Powered-By': '^Express$' } },
      { headers: { 'x-powered-by': 'Express' } },
    );
    expect(hit?.evidence).toBe('header x-powered-by: "Express"');
  });

  test('cookies: name case-insensitive, value never shown in evidence', () => {
    expect(run({ cookies: { _GA: '' } }, { cookies: { _ga: 'GA1.1.1' } })[0]?.evidence).toBe(
      'cookie _ga exists',
    );
    const [hit] = run({ cookies: { session: '^s-' } }, { cookies: { session: 's-SECRET-TOKEN' } });
    expect(hit?.evidence).toBe('cookie session (value matches)');
    expect(JSON.stringify(hit)).not.toContain('SECRET');
  });

  test('cookies: a key written as a regex matches real cookie names', () => {
    expect(
      run({ cookies: { 'SESS[a-f0-9]{32}': '' } }, { cookies: { [`SESS${'b'.repeat(32)}`]: '1' } }),
    ).toHaveLength(1);
  });

  test('js: path exists (empty pattern) and value with version', () => {
    expect(run({ js: { Shopify: '' } }, { js: { Shopify: '[object Object]' } })[0]?.evidence).toBe(
      'js Shopify exists',
    );
    const [hit] = run(
      { js: { 'jQuery.fn.jquery': '([\\d.]+)\\;version:\\1' } },
      { js: { 'jQuery.fn.jquery': '3.7.1' } },
    );
    expect(hit?.version).toBe('3.7.1');
  });

  test('js paths are case-sensitive', () => {
    expect(run({ js: { Shopify: '' } }, { js: { shopify: 'x' } })).toEqual([]);
  });

  test('dom: plain selector exists', () => {
    expect(run({ dom: '#__next' }, { dom: { '#__next': {} } })[0]?.evidence).toBe(
      'dom "#__next" exists',
    );
  });

  test('dom: object form with exists, text, attributes and properties', () => {
    const raw: RawTechnology = {
      dom: {
        'a.login': { exists: '' },
        'head > title': { text: 'Central Authentication Service' },
        "a[href*='amazon.com']": { attributes: { href: '&tag=' } },
        '#app': { properties: { __vue__: '' } },
      },
    };
    const hits = run(raw, {
      dom: {
        'a.login': {},
        'head > title': { text: ['CAS – Central Authentication Service'] },
        "a[href*='amazon.com']": {
          attributes: { href: ['https://amazon.com/x', 'https://amazon.com/y?a=1&tag=z'] },
        },
        '#app': { properties: { __vue__: ['[object Object]'] } },
      },
    });
    expect(hits.map((h) => h.evidence)).toEqual([
      'dom "a.login" exists',
      'dom "head > title" text: "Central Authentication Service"',
      'dom "a[href*=\'amazon.com\']" attribute href: "&tag="',
      'dom "#app" property __vue__ exists',
    ]);
  });

  test('dom: object form without exists needs its text/attribute to match', () => {
    expect(run({ dom: { title: { text: 'Foo' } } }, { dom: { title: { text: ['Bar'] } } })).toEqual(
      [],
    );
  });

  test('xhr (requested hostnames)', () => {
    expect(run({ xhr: '\\.hotjar\\.com' }, { xhr: ['static.hotjar.com'] })).toHaveLength(1);
  });

  test('dns, record type matched case-insensitively', () => {
    const [hit] = run(
      { dns: { MX: 'aspmx\\.l\\.google\\.com' } },
      { dns: { mx: ['1 aspmx.l.google.com.'] } },
    );
    expect(hit?.evidence).toBe('dns mx: "aspmx.l.google.com"');
  });

  test('certIssuer', () => {
    expect(run({ certIssuer: "Let's Encrypt" }, { certIssuer: "Let's Encrypt R11" })).toHaveLength(
      1,
    );
  });

  test('robots', () => {
    expect(
      run({ robots: 'Disallow: /wp-admin/' }, { robots: 'User-agent: *\nDisallow: /wp-admin/' }),
    ).toHaveLength(1);
  });

  test('a weak pattern carries its confidence', () => {
    expect(run({ html: 'foo\\;confidence:50' }, { html: 'foo' })[0]?.confidence).toBe(50);
  });
});

describe('safety', () => {
  test('HTML past 1 MB is never matched', () => {
    const html = `${'a'.repeat(CAPS.html)}MARKER`;
    expect(prepare({ url: '', html }).html[0]?.length).toBe(CAPS.html);
    expect(run({ html: 'MARKER' }, { html })).toEqual([]);
    expect(run({ html: 'MARKER' }, { html: 'MARKER' })).toHaveLength(1);
  });

  test('each inline script is capped at 100 KB, and the number of scripts is capped', () => {
    const big = `${'x'.repeat(CAPS.script)}MARKER`;
    expect(run({ scripts: 'MARKER' }, { scripts: [big] })).toEqual([]);
    const many = [...Array<string>(CAPS.scriptCount).fill('nothing'), 'MARKER'];
    expect(run({ scripts: 'MARKER' }, { scripts: many })).toEqual([]);
  });

  test('text, css and long header values are capped too', () => {
    const p = prepare({
      url: '',
      text: 't'.repeat(CAPS.text + 1),
      css: 'c'.repeat(CAPS.css + 1),
      headers: { server: 's'.repeat(CAPS.value + 1) },
    });
    expect(p.text[0]?.length).toBe(CAPS.text);
    expect(p.css[0]?.length).toBe(CAPS.css);
    expect(p.headers.get('server')?.[0]?.length).toBe(CAPS.value);
  });

  test('evidence is truncated to about 100 characters and has no control characters', () => {
    const q = quote(`a\u0000b${'x'.repeat(300)}`);
    expect(q.length).toBeLessThanOrEqual(CAPS.evidence + 3);
    expect(q).not.toContain('\\u0000');
  });

  test('a DOM selector named like an Object.prototype key is not "found" by accident', () => {
    expect(run({ dom: 'constructor' }, { dom: {} })).toEqual([]);
  });

  test('empty values never match, even with an "exists" pattern', () => {
    expect(run({ html: '', url: '', text: '' }, { html: '', text: '' })).toEqual([]);
  });
});

describe('getProbes', () => {
  test('returns deduplicated, sorted JS paths and DOM selectors, plus what to read per selector', () => {
    const db = loadDb({
      categories: { '1': { name: 'Test' } },
      technologies: [
        {
          A: { cats: [1], js: { Shopify: '', 'jQuery.fn.jquery': '' }, dom: ['#app', '.x'] },
          B: {
            cats: [1],
            js: { Shopify: '' },
            dom: { '#app': { attributes: { 'data-v': '' }, text: 'hi' } },
          },
        },
      ],
    });
    expect(getProbes(db)).toEqual({
      jsPaths: ['Shopify', 'jQuery.fn.jquery'],
      domSelectors: ['#app', '.x'],
      dom: { '#app': { text: true, attributes: ['data-v'] } },
    });
  });
});

test('html tag scans stay linear on a page of unclosed tags (was 68 s on 200 KB)', () => {
  const html = { html: '<link[^>]+href="[^"]+\\.foo\\.css' };
  const start = Date.now();
  // The literal up front gets past the prefilter, so the regex really runs.
  expect(run(html, { html: `.foo.css${'<link '.repeat(100_000)}` })).toEqual([]);
  expect(Date.now() - start).toBeLessThan(1000);
  expect(run(html, { html: '<link rel="stylesheet" href="/a.foo.css">' })).toHaveLength(1);
});
