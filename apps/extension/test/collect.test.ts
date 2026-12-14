import { detect } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSignals,
  collectIsolated,
  collectMain,
  type IsolatedResult,
  type Limits,
  parseCookies,
} from '../src/lib/collect.ts';

const LIM: Limits = {
  html: 50,
  text: 1000,
  css: 1000,
  script: 5,
  scriptCount: 1,
  listCount: 10,
  elements: 2,
  value: 8,
};

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  document.body.replaceChildren();
  // biome-ignore lint/suspicious/noDocumentCookie: test fixture, jsdom has no Cookie Store API
  document.cookie = 'a=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

function page() {
  document.head.insertAdjacentHTML(
    'beforeend',
    `<meta name="Generator" content="WordPress 6.4.2">
     <meta property="og:type" content="website">
     <style>.wp-block{}</style>
     <script src="https://cdn.example/jquery.min.js"></script>
     <script>window.first = 1234567890</script>
     <script>window.second = 2</script>`,
  );
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div id="app" data-v="3.4.0">hello world, long text</div><div class="x"></div><div class="x"></div><div class="x"></div>',
  );
  // biome-ignore lint/suspicious/noDocumentCookie: test fixture, jsdom has no Cookie Store API
  document.cookie = 'a=1';
}

describe('collectIsolated', () => {
  it('reads meta, scripts, css, DOM probes, cookies and headers, within the caps', async () => {
    page();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { headers: { 'X-Powered-By': 'Express' } })),
    );
    const r = await collectIsolated(
      {
        domSelectors: ['#app', '.x', '.missing', ':::bad'],
        dom: { '#app': { text: true, attributes: ['data-v', 'nope'] } },
      },
      LIM,
    );
    expect(r.meta).toEqual({ generator: ['WordPres'], 'og:type': ['website'] });
    expect(r.scriptSrc).toEqual(['https://cdn.example/jquery.min.js']);
    expect(r.scripts).toEqual(['windo']); // one inline script, 5 chars
    expect(r.css).toBe('.wp-block{}');
    expect(r.dom).toEqual({
      '#app': { text: ['hello wo'], attributes: { 'data-v': ['3.4.0'] } },
      '.x': {},
    });
    expect(r.cookie).toBe('a=1');
    expect(r.headers).toEqual({ 'x-powered-by': 'Express' });
    expect(r.xhr).toEqual([location.hostname]);
    expect(r.html?.length).toBe(50);
  });

  it('reads a sandboxed page, where document.cookie throws', async () => {
    // CSP `sandbox` without allow-same-origin (raw.githubusercontent.com, user-content hosts).
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('opaque origin')));
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get() {
        throw new DOMException('The document is sandboxed', 'SecurityError');
      },
    });
    try {
      const r = await collectIsolated({ domSelectors: [], dom: {} }, LIM);
      expect(r.cookie).toBe('');
      expect(r.url).toBe(location.href);
    } finally {
      delete (document as unknown as Record<string, unknown>).cookie; // back to Document.prototype's
    }
  });

  it('returns headers: null when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('blocked')));
    const r = await collectIsolated({ domSelectors: [], dom: {} }, LIM);
    expect(r.headers).toBeNull();
  });
});

describe('collectMain', () => {
  it('reports existing paths as strings, skips missing ones, survives throwing getters', () => {
    const w = window as unknown as Record<string, unknown>;
    w.jQuery = { fn: { jquery: '3.7.1' } };
    w.bare = Object.create(null);
    Object.defineProperty(w, 'trap', {
      configurable: true,
      get() {
        throw new Error('nope');
      },
    });
    const el = document.createElement('div');
    el.id = 'root';
    (el as unknown as Record<string, unknown>)._reactRootContainer = { a: 1 };
    document.body.append(el);

    const r = collectMain(
      ['jQuery.fn.jquery', 'jQuery.fn', 'missing.path', 'trap.x', 'bare'],
      { '#root': ['_reactRootContainer', 'absent'], ':::bad': ['x'] },
      LIM,
    );
    expect(r.js).toEqual({
      'jQuery.fn.jquery': '3.7.1',
      'jQuery.fn': '[object ',
      bare: '[object Object]',
    });
    expect(r.domProps).toEqual({ '#root': { _reactRootContainer: ['[object '] } });
    for (const k of ['jQuery', 'bare', 'trap']) delete w[k];
  });

  it("returns an object the page's Object.prototype.then can't turn into a never-settling thenable", () => {
    // Chrome resolves a MAIN-world result like a promise, so an inherited `then` decides the result.
    const proto = Object.prototype as Record<string, unknown>;
    // biome-ignore lint/suspicious/noThenProperty: reproduces a page that defines it
    proto.then = () => {};
    try {
      expect('then' in collectMain([], {}, LIM)).toBe(false);
    } finally {
      delete proto.then;
    }
  });
});

describe('parseCookies', () => {
  it('splits name=value pairs, keeps = inside values, ignores blanks', () => {
    expect(parseCookies('a=1; b=x=y;  ; flag')).toEqual({ a: '1', b: 'x=y', flag: '' });
    expect(parseCookies('')).toEqual({});
  });
});

describe('buildSignals', () => {
  const iso: IsolatedResult = {
    url: 'https://shop.example/',
    html: '<html></html>',
    dom: { '#root': { text: ['x'] } },
    cookie: '_shopify_y=1',
    headers: null,
  };

  it('merges MAIN-world properties into DOM hits and omits failed headers', () => {
    const s = buildSignals(iso, {
      js: { 'Shopify.shop': 'x' },
      domProps: { '#root': { _reactRootContainer: ['[object Object]'] }, '#new': { __k: ['1'] } },
    });
    expect(s).toEqual({
      url: 'https://shop.example/',
      html: '<html></html>',
      cookies: { _shopify_y: '1' },
      js: { 'Shopify.shop': 'x' },
      dom: {
        '#root': { text: ['x'], properties: { _reactRootContainer: ['[object Object]'] } },
        '#new': { properties: { __k: ['1'] } },
      },
    });
    expect('headers' in s).toBe(false);
  });

  it('keeps headers and tolerates a missing MAIN-world result; detect() runs on it', () => {
    const s = buildSignals({ ...iso, headers: { 'x-powered-by': 'Express' } }, undefined);
    expect(s.js).toEqual({});
    expect(detect(s, defaultDb()).map((d) => d.slug)).toContain('express');
  });
});
