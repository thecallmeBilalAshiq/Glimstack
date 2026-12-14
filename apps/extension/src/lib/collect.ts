// In-page collectors (PLAN §7 "Flow when the user clicks"), mirroring scripts/lib/collect-page.ts.
// collectIsolated and collectMain are serialized by chrome.scripting.executeScript, so each must be
// self-contained: no imports, no outer variables, everything arrives through arguments.
import type { DomHit, Probes, Signals } from '@glimstack/engine';

/** Collector caps; the engine caps again (CAPS), these just keep the message small. */
export type Limits = {
  html: number;
  text: number;
  css: number;
  script: number;
  scriptCount: number;
  listCount: number;
  /** Elements read per DOM selector. */
  elements: number;
  /** Characters per js / dom / meta value. */
  value: number;
};

export type IsolatedResult = Omit<Signals, 'url' | 'headers' | 'cookies' | 'js'> & {
  url: string;
  cookie: string;
  /** null when the same-origin fetch failed: header detections are skipped. */
  headers: Record<string, string> | null;
};

export type MainResult = {
  js: Record<string, string>;
  /** selector → property → values. Page expandos like `_reactRootContainer` exist only in the MAIN world. */
  domProps: Record<string, Record<string, string[]>>;
};

/** ISOLATED world: HTML, text, CSS, scripts, meta, DOM text/attributes, cookies, hostnames, headers. */
export async function collectIsolated(
  probes: Pick<Probes, 'domSelectors' | 'dom'>,
  lim: Limits,
  fetchHeaders = true,
): Promise<IsolatedResult> {
  const cap = (s: string, n = lim.value) => s.slice(0, n);
  const meta: Record<string, string[]> = {};
  for (const m of document.querySelectorAll('meta')) {
    const key = (m.getAttribute('name') ?? m.getAttribute('property'))?.toLowerCase();
    const content = m.getAttribute('content');
    if (key && content !== null) meta[key] = [...(meta[key] ?? []), cap(content)];
  }
  const dom: Record<string, DomHit> = {};
  for (const selector of probes.domSelectors) {
    let els: Element[];
    try {
      els = [...document.querySelectorAll(selector)].slice(0, lim.elements);
    } catch {
      continue; // upstream selector the browser can't parse
    }
    if (els.length === 0) continue;
    const spec = probes.dom[selector];
    const hit: DomHit = {};
    if (spec?.text) hit.text = els.map((e) => cap(e.textContent ?? ''));
    if (spec?.attributes) {
      hit.attributes = {};
      for (const a of spec.attributes) {
        const vals = els.map((e) => e.getAttribute(a)).filter((x): x is string => x !== null);
        if (vals.length > 0) hit.attributes[a] = vals.map((v) => cap(v));
      }
    }
    dom[selector] = hit;
  }
  // Every host the page loaded from, first-party included, like the fixture recorder.
  const hosts = new Set([location.hostname]);
  for (const e of performance.getEntriesByType('resource')) {
    try {
      hosts.add(new URL(e.name).hostname);
    } catch {}
  }
  // One same-origin request (PLAN §7); the content script shares the page's origin.
  // Skipped when auto-detect already captured the real headers (GS-24).
  let headers: Record<string, string> | null = null;
  if (fetchHeaders)
    try {
      const r = await fetch(location.href, { signal: AbortSignal.timeout(5000) });
      headers = Object.fromEntries(r.headers);
      r.body?.cancel().catch(() => {});
    } catch {}
  let cookie = '';
  try {
    cookie = document.cookie;
  } catch {} // a sandboxed page (CSP `sandbox`) throws SecurityError
  const scripts = [...document.scripts];
  return {
    url: location.href,
    html: cap(document.documentElement.outerHTML, lim.html),
    // biome-ignore lint/performance/useDomNodeTextContent: Signals.text is the visible text, which only innerText gives
    text: cap(document.body?.innerText ?? '', lim.text),
    css: cap(
      [...document.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n'),
      lim.css,
    ),
    scripts: scripts
      .filter((s) => !s.src)
      .slice(0, lim.scriptCount)
      .map((s) => cap(s.textContent ?? '', lim.script)),
    scriptSrc: scripts
      .filter((s) => s.src)
      .slice(0, lim.listCount)
      .map((s) => s.src),
    meta,
    dom,
    xhr: [...hosts].sort().slice(0, lim.listCount),
    cookie,
    headers,
  };
}

/** MAIN world: JS globals and DOM expando properties, which the isolated world can't see. */
export function collectMain(
  jsPaths: string[],
  domProps: Record<string, string[]>,
  lim: Pick<Limits, 'elements' | 'value'>,
): MainResult {
  // String() throws on objects without a usable toString (null prototype, odd Symbol.toPrimitive).
  const str = (x: unknown) => {
    try {
      return String(x).slice(0, lim.value);
    } catch {
      return Object.prototype.toString.call(x);
    }
  };
  const js: Record<string, string> = {};
  for (const path of jsPaths) {
    let v: unknown = window;
    for (const part of path.split('.')) {
      try {
        v = v == null ? undefined : (v as Record<string, unknown>)[part];
      } catch {
        v = undefined; // a getter threw
      }
    }
    if (v !== undefined && v !== null) js[path] = str(v);
  }
  const props: MainResult['domProps'] = {};
  for (const [selector, names] of Object.entries(domProps)) {
    let els: Element[];
    try {
      els = [...document.querySelectorAll(selector)].slice(0, lim.elements);
    } catch {
      continue;
    }
    for (const p of names) {
      const vals = els
        .map((e) => {
          try {
            return (e as unknown as Record<string, unknown>)[p];
          } catch {
            return undefined;
          }
        })
        .filter((x) => x !== undefined && x !== null);
      if (vals.length > 0) props[selector] = { ...props[selector], [p]: vals.map(str) };
    }
  }
  // No prototype: Chrome resolves the result like a promise, and a page's Object.prototype.then
  // would otherwise hang the scan or drop this result.
  return { __proto__: null, js, domProps: props } as MainResult;
}

/** `a=1; b=2` → { a: '1', b: '2' }. HttpOnly cookies never appear in document.cookie. */
export function parseCookies(cookie: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of cookie.split(';')) {
    const i = part.indexOf('=');
    const name = (i === -1 ? part : part.slice(0, i)).trim();
    if (name) out[name] = i === -1 ? '' : part.slice(i + 1).trim();
  }
  return out;
}

/** Merges both collectors' output into the engine's Signals. */
export function buildSignals(iso: IsolatedResult, main: MainResult | undefined): Signals {
  const { cookie, headers, ...rest } = iso;
  const dom = { ...iso.dom };
  for (const [selector, properties] of Object.entries(main?.domProps ?? {}))
    dom[selector] = { ...dom[selector], properties };
  return {
    ...rest,
    cookies: parseCookies(cookie),
    ...(headers && { headers }),
    js: main?.js ?? {},
    dom,
  };
}

/** The selectors whose patterns need DOM properties, for the MAIN-world collector. */
export function propertyProbes(probes: Probes): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [selector, spec] of Object.entries(probes.dom))
    if (spec.properties) out[selector] = spec.properties;
  return out;
}
