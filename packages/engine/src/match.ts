// Step 2 of the pipeline (PLAN §6): match every signal field against every technology and record
// evidence for each hit (GS-05). The resolver (resolve.ts) then adds confidence, implies and rules.
//
// Inputs come from strangers' web pages, so everything is capped before any regex runs. Caps bound
// the cost of a slow regex (ReDoS) and keep evidence short. The scanner also runs detect() in a
// worker thread with a 3 s limit (GS-15); the extension relies on these caps alone.
//
// Speed: a regex runs only when the value contains its required literal (Pattern.literals). Without
// that, every `html` pattern scanned the whole HTML: ~640 ms on a 1 MB page (GS-07 fixtures).
import { resolveVersion } from './patterns.ts';
import type {
  FingerprintDb,
  KeyedPatterns,
  Pattern,
  Probes,
  Signals,
  Technology,
} from './types.ts';

/** Input caps, in characters (or items for lists). Exported for tests and for collectors to mirror. */
export const CAPS = {
  html: 1_000_000,
  script: 100_000,
  scriptCount: 200,
  text: 200_000,
  css: 500_000,
  robots: 50_000,
  /** url, each scriptSrc, header, cookie, meta, js, dns, dom value. */
  value: 4_000,
  /** scriptSrc, xhr, dns records, dom values, meta values per name. */
  listCount: 500,
  /** Longest matched text quoted in evidence. */
  evidence: 100,
} as const;

/** One pattern of one technology matched. */
export type Hit = {
  slug: string;
  confidence: number;
  version?: string;
  evidence: string;
};

const cap = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s);
const capList = (list: readonly string[] | undefined, n: number, each: number): string[] =>
  (list ?? []).slice(0, n).map((s) => cap(String(s), each));

/** Shortens a matched string for evidence, and strips control characters. */
export function quote(s: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters is the point
  const clean = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return JSON.stringify(clean.length > CAPS.evidence ? `${clean.slice(0, CAPS.evidence)}…` : clean);
}

/** Inputs after capping. Built once per detect() call and shared by every technology. */
type Prepared = {
  url: string[];
  html: string[];
  text: string[];
  css: string[];
  robots: string[];
  scripts: string[];
  scriptSrc: string[];
  xhr: string[];
  certIssuer: string[];
  headers: Map<string, string[]>;
  cookies: Map<string, string[]>;
  meta: Map<string, string[]>;
  js: Map<string, string[]>;
  dns: Map<string, string[]>;
};

const nonEmpty = (s: string | undefined): string[] => (s ? [s] : []);

function keyedMap(
  obj: Record<string, string | string[]> | undefined,
  lowercase: boolean,
  count: number,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = lowercase ? k.toLowerCase() : k;
    const values = capList(Array.isArray(v) ? v : [v], count, CAPS.value);
    map.set(key, [...(map.get(key) ?? []), ...values]);
  }
  return map;
}

/** Applies every cap. Exported so tests can prove oversized input is cut. */
export function prepare(s: Signals): Prepared {
  return {
    url: nonEmpty(cap(s.url ?? '', CAPS.value)),
    html: nonEmpty(s.html && cap(s.html, CAPS.html)),
    text: nonEmpty(s.text && cap(s.text, CAPS.text)),
    css: nonEmpty(s.css && cap(s.css, CAPS.css)),
    robots: nonEmpty(s.robots && cap(s.robots, CAPS.robots)),
    scripts: capList(s.scripts, CAPS.scriptCount, CAPS.script).filter(Boolean),
    scriptSrc: capList(s.scriptSrc, CAPS.listCount, CAPS.value).filter(Boolean),
    xhr: capList(s.xhr, CAPS.listCount, CAPS.value).filter(Boolean),
    certIssuer: nonEmpty(s.certIssuer && cap(s.certIssuer, CAPS.value)),
    headers: keyedMap(s.headers, true, 1),
    cookies: keyedMap(s.cookies, true, 1),
    meta: keyedMap(s.meta, true, CAPS.listCount),
    js: keyedMap(s.js, false, 1),
    dns: keyedMap(s.dns, true, CAPS.listCount),
  };
}

/** A value prepared for the literal prefilter. `grams` is set only for long values. */
type Lowered = { text: string; grams?: Uint32Array };

/** Values at least this long get a trigram set; for shorter ones `includes` alone is cheap. */
const GRAM_MIN = 4096;

// 3 chars × 7 bits = 21 bits: one bit per ASCII trigram, so the set is exact for ASCII literals.
// Non-ASCII chars fold onto ASCII codes, which can only add bits, never drop one.
const gram = (a: number, b: number, c: number) => ((a & 127) << 14) | ((b & 127) << 7) | (c & 127);

function trigrams(text: string): Uint32Array {
  const bits = new Uint32Array(1 << 16);
  for (let i = 0; i + 2 < text.length; i++) {
    const h = gram(text.charCodeAt(i), text.charCodeAt(i + 1), text.charCodeAt(i + 2));
    bits[h >>> 5] = (bits[h >>> 5] as number) | (1 << (h & 31));
  }
  return bits;
}

/** Whether `v` contains `literal`. The trigram set rules out most misses without scanning the text. */
function contains(v: Lowered, literal: string): boolean {
  if (v.grams) {
    for (let i = 0; i + 2 < literal.length; i++) {
      const h = gram(literal.charCodeAt(i), literal.charCodeAt(i + 1), literal.charCodeAt(i + 2));
      if (((v.grams[h >>> 5] as number) & (1 << (h & 31))) === 0) return false;
    }
  }
  return v.text.includes(literal);
}

// Filled during one match() call, emptied after it.
let lowered = new Map<string, Lowered>();
function lower(s: string): Lowered {
  let l = lowered.get(s);
  if (l === undefined) {
    const text = s.toLowerCase();
    l = text.length >= GRAM_MIN ? { text, grams: trigrams(text) } : { text };
    lowered.set(s, l);
  }
  return l;
}

// A list's values joined by NUL; a literal found here may still span two values, so test() rechecks each.
const joined = new WeakMap<readonly string[], Lowered>();
function lowerList(values: readonly string[]): Lowered {
  let l = joined.get(values);
  if (l === undefined) {
    l = lower(values.join('\u0000'));
    joined.set(values, l);
  }
  return l;
}

/** Tries one pattern against values. The first value that matches gives the hit. */
function test(
  p: Pattern,
  values: readonly string[],
  slug: string,
  describe: (matched: string) => string,
): Hit | null {
  // One check against the whole list first: if no value can contain a literal, skip them all.
  if (p.literals !== undefined && values.length > 1) {
    const all = lowerList(values);
    if (!p.literals.some((lit) => contains(all, lit))) return null;
  }
  for (const value of values) {
    if (p.literals !== undefined) {
      const l = lower(value);
      if (!p.literals.some((lit) => contains(l, lit))) continue;
    }
    const m = p.regex.exec(value);
    if (!m) continue;
    const hit: Hit = { slug, confidence: p.confidence, evidence: describe(m[0] || value) };
    if (p.version !== undefined) {
      const v = resolveVersion(p.version, m);
      if (v !== undefined) hit.version = v;
    }
    return hit;
  }
  return null;
}

function matchList(
  t: Technology,
  patterns: Pattern[],
  values: string[],
  label: string,
  out: Hit[],
) {
  if (values.length === 0) return;
  for (const p of patterns) {
    const hit = test(p, values, t.slug, (m) => `${label}: ${quote(m)}`);
    if (hit) out.push(hit);
  }
}

/** Values whose key equals `k.key`, or matches `k.keyRegex` when upstream wrote the key as a regex. */
function valuesFor(k: KeyedPatterns, map: Map<string, string[]>): [string, string[]][] {
  if (!k.keyRegex) {
    const v = map.get(k.key);
    return v ? [[k.key, v]] : [];
  }
  const regex = k.keyRegex;
  return [...map].filter(([key]) => regex.test(key) || key === k.key);
}

function matchKeyed(
  t: Technology,
  patterns: KeyedPatterns[],
  map: Map<string, string[]>,
  label: string,
  out: Hit[],
  /** Cookies: never quote the value in evidence, it may be a session token. */
  hideValue = false,
) {
  if (map.size === 0) return;
  for (const k of patterns) {
    for (const [key, values] of valuesFor(k, map)) {
      for (const p of k.patterns) {
        const hit = test(p, values, t.slug, (m) =>
          p.regex.source === '(?:)'
            ? `${label} ${key} exists`
            : hideValue
              ? `${label} ${key} (value matches)`
              : `${label} ${key}: ${quote(m)}`,
        );
        if (hit) out.push(hit);
      }
    }
  }
}

function matchDom(t: Technology, dom: Signals['dom'], out: Hit[]) {
  if (!dom) return;
  for (const d of t.dom) {
    const found = Object.hasOwn(dom, d.selector) ? dom[d.selector] : undefined;
    if (!found) continue;
    if (d.exists)
      out.push({ slug: t.slug, confidence: 100, evidence: `dom ${quote(d.selector)} exists` });
    matchList(
      t,
      d.text,
      capList(found.text, CAPS.listCount, CAPS.value),
      `dom ${quote(d.selector)} text`,
      out,
    );
    for (const [kind, specs, values] of [
      ['attribute', d.attributes, found.attributes],
      ['property', d.properties, found.properties],
    ] as const) {
      if (specs.length === 0 || !values) continue;
      matchKeyed(
        t,
        specs,
        keyedMap(values, false, CAPS.listCount),
        `dom ${quote(d.selector)} ${kind}`,
        out,
      );
    }
  }
}

/** Every hit for every technology. Pure and deterministic: same input, same order. */
export function match(signals: Signals, db: FingerprintDb): Hit[] {
  const s = prepare(signals);
  const out: Hit[] = [];
  try {
    matchAll(s, signals, db, out);
  } finally {
    lowered = new Map();
  }
  return out;
}

function matchAll(s: Prepared, signals: Signals, db: FingerprintDb, out: Hit[]) {
  for (const t of db.technologies) {
    matchList(t, t.url, s.url, 'url', out);
    matchList(t, t.html, s.html, 'html', out);
    matchList(t, t.text, s.text, 'text', out);
    matchList(t, t.css, s.css, 'css', out);
    matchList(t, t.robots, s.robots, 'robots.txt', out);
    matchList(t, t.scripts, s.scripts, 'inline script', out);
    matchList(t, t.scriptSrc, s.scriptSrc, 'script src', out);
    matchList(t, t.xhr, s.xhr, 'request to', out);
    matchList(t, t.certIssuer, s.certIssuer, 'TLS certificate issuer', out);
    matchKeyed(t, t.headers, s.headers, 'header', out);
    matchKeyed(t, t.cookies, s.cookies, 'cookie', out, true);
    matchKeyed(t, t.meta, s.meta, 'meta', out);
    matchKeyed(t, t.js, s.js, 'js', out);
    matchKeyed(t, t.dns, s.dns, 'dns', out);
    matchDom(t, signals.dom, out);
  }
}

/**
 * What collectors must read so `js` and `dom` patterns can match. The extension and the scanner
 * don't know about thousands of technologies; they ask the engine which globals and selectors to check.
 */
export function getProbes(db: FingerprintDb): Probes {
  const jsPaths = new Set<string>();
  const selectors = new Set<string>();
  const details = new Map<
    string,
    { text?: true; attributes: Set<string>; properties: Set<string> }
  >();
  for (const t of db.technologies) {
    for (const k of t.js) jsPaths.add(k.key);
    for (const d of t.dom) {
      selectors.add(d.selector);
      if (d.text.length === 0 && d.attributes.length === 0 && d.properties.length === 0) continue;
      const entry = details.get(d.selector) ?? { attributes: new Set(), properties: new Set() };
      if (d.text.length > 0) entry.text = true;
      for (const a of d.attributes) entry.attributes.add(a.key);
      for (const p of d.properties) entry.properties.add(p.key);
      details.set(d.selector, entry);
    }
  }
  const dom: Probes['dom'] = {};
  for (const [selector, e] of [...details].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const spec: Probes['dom'][string] = {};
    if (e.text) spec.text = true;
    if (e.attributes.size > 0) spec.attributes = [...e.attributes].sort();
    if (e.properties.size > 0) spec.properties = [...e.properties].sort();
    dom[selector] = spec;
  }
  return { jsPaths: [...jsPaths].sort(), domSelectors: [...selectors].sort(), dom };
}
