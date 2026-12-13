// The engine's shared shapes (PLAN §6). Three layers:
//   1. Signals: what a collector saw on a page (extension or scanner). Input to detect().
//   2. Raw*: the upstream fingerprint JSON exactly as webappanalyzer ships it.
//   3. Technology / FingerprintDb: the same fingerprints after loadDb() parsed and compiled them.
// Detection is the output.

// ---------------------------------------------------------------- 1. Signals (collector output)

export type DnsType = 'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt' | 'soa';

/** What the collector found for one DOM selector. The key being present in `Signals.dom` means "exists". */
export type DomHit = {
  /** textContent of the matched elements (collector caps count and length). */
  text?: string[];
  /** attribute name → values across matched elements. Only the names `getProbes().dom` asks for. */
  attributes?: Record<string, string[]>;
  /** JS property name → String(value) across matched elements. Only the names `getProbes().dom` asks for. */
  properties?: Record<string, string[]>;
};

/**
 * Everything a collector can report about a page. Every field except `url` is optional, because the
 * extension and the scanner can collect different subsets (the extension has no DNS or TLS, for example).
 */
export type Signals = {
  url: string;
  /** Raw HTML. Capped at 1 MB by the matcher. */
  html?: string;
  /** Visible text. */
  text?: string;
  css?: string;
  /** Inline script bodies. */
  scripts?: string[];
  /** `src` of every `<script>`. */
  scriptSrc?: string[];
  /** Response headers of the main document, lowercase names. */
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  /** `<meta>` tags: lowercase name or property → contents. */
  meta?: Record<string, string[]>;
  /** JS global path → String(value). Only paths that exist. Paths come from `getProbes().jsPaths`. */
  js?: Record<string, string>;
  /** Selector → what was found. Selectors come from `getProbes().domSelectors`. */
  dom?: Record<string, DomHit>;
  /** Hostnames the page requested. */
  xhr?: string[];
  dns?: Partial<Record<DnsType, string[]>>;
  certIssuer?: string;
  robots?: string;
  /** Uncaught errors and `console.error` messages during load, plus mixed-content warnings (PLAN §26). */
  consoleErrors?: string[];
  /** Requests that failed or answered with a status ≥ 400. */
  failedRequests?: FailedRequest[];
  /** Absolute `href` of every link on the page, including `mailto:` and `tel:`. */
  links?: string[];
};

/** A request (or checked link) that failed: `status` when the server answered, `error` when it didn't. */
export type FailedRequest = { url: string; status?: number; error?: string; type?: string };

// ---------------------------------------------------------------- Output

export type Detection = {
  slug: string;
  name: string;
  /** Category names, e.g. ["CMS", "Blogs"]. */
  categories: string[];
  version?: string;
  /** 0–100. Below 100 means some evidence was weak. */
  confidence: number;
  /** File name inside fingerprints/upstream/icons (may be missing on disk, D-022). */
  icon?: string;
  website?: string;
  /** Why we think so, e.g. `header x-powered-by: "Express"` or `implied by WooCommerce`. */
  evidence: string[];
};

// ---------------------------------------------------------------- 2. Raw upstream fingerprints

/** Upstream mostly uses arrays, but older entries and hand-written custom ones may use a single string. */
export type OneOrMany<T> = T | T[];

export type RawDomSpec = {
  exists?: string;
  text?: string;
  attributes?: Record<string, string>;
  properties?: Record<string, string>;
};

/** One technology as written in `technologies/*.json` (see upstream schema.json). */
export type RawTechnology = {
  cats?: number[];
  website?: string;
  icon?: string;
  description?: string;
  url?: OneOrMany<string>;
  html?: OneOrMany<string>;
  text?: OneOrMany<string>;
  css?: OneOrMany<string>;
  robots?: OneOrMany<string>;
  scripts?: OneOrMany<string>;
  scriptSrc?: OneOrMany<string>;
  xhr?: OneOrMany<string>;
  certIssuer?: OneOrMany<string>;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  meta?: Record<string, OneOrMany<string>>;
  js?: Record<string, string>;
  dns?: Record<string, OneOrMany<string>>;
  dom?: OneOrMany<string> | Record<string, RawDomSpec>;
  implies?: OneOrMany<string>;
  excludes?: OneOrMany<string>;
  requires?: OneOrMany<string>;
  requiresCategory?: OneOrMany<number>;
  /** Server-only extra HTTP requests. Ignored until a later card (PLAN §6 Safety). */
  probe?: Record<string, string>;
};

export type RawTechnologies = Record<string, RawTechnology>;
export type RawCategories = Record<string, { name: string; priority?: number; groups?: number[] }>;

export type RawFingerprints = {
  /** One object per upstream file (`_.json`, `a.json` … `z.json`), merged in order. */
  technologies: RawTechnologies[];
  categories: RawCategories;
  /** Glimstack's own entries; each replaces the upstream entry with the same slug. */
  custom?: RawTechnologies;
};

// ---------------------------------------------------------------- 3. Compiled database

/** One parsed `regex\;version:\1\;confidence:50` string. */
export type Pattern = {
  /** The original upstream string, kept for evidence and debugging. */
  source: string;
  /** Case-insensitive. An empty regex means "the key exists" and matches anything. */
  regex: RegExp;
  /** Version template such as `\1`, `\1?a:b` or `6`. */
  version?: string;
  /** 0–100, default 100. */
  confidence: number;
  /** Lowercase texts: every match contains at least one. The matcher skips the regex when the value has none. */
  literals?: string[];
};

/** Patterns for a keyed field (headers, cookies, meta, js, dns). */
export type KeyedPatterns = {
  /** Lowercased for headers, cookies, meta and dns. Exact for js (JS paths are case-sensitive). */
  key: string;
  /** Set when upstream wrote the key as a regex (20 cookie names do, e.g. `SESS[a-f0-9]{32}`). */
  keyRegex?: RegExp;
  patterns: Pattern[];
};

export type DomPattern = {
  selector: string;
  /** Plain selector form, or `{ exists: "" }`: matching the selector is enough. */
  exists: boolean;
  text: Pattern[];
  attributes: KeyedPatterns[];
  properties: KeyedPatterns[];
};

/** A reference from implies / excludes / requires, resolved to a slug. */
export type TechRef = { slug: string; name: string; confidence: number; version?: string };

export type Technology = {
  slug: string;
  name: string;
  categories: number[];
  website?: string;
  icon?: string;
  description?: string;
  url: Pattern[];
  html: Pattern[];
  text: Pattern[];
  css: Pattern[];
  robots: Pattern[];
  scripts: Pattern[];
  scriptSrc: Pattern[];
  xhr: Pattern[];
  certIssuer: Pattern[];
  headers: KeyedPatterns[];
  cookies: KeyedPatterns[];
  meta: KeyedPatterns[];
  js: KeyedPatterns[];
  dns: KeyedPatterns[];
  dom: DomPattern[];
  implies: TechRef[];
  excludes: TechRef[];
  requires: TechRef[];
  requiresCategory: number[];
};

export type Category = { id: number; name: string; priority: number };

export type FingerprintDb = {
  /** Sorted by slug, so every run iterates in the same order. */
  technologies: Technology[];
  bySlug: ReadonlyMap<string, Technology>;
  categories: ReadonlyMap<number, Category>;
  /** Invalid regexes, duplicate slugs and unknown references, each skipped. The loader never throws on bad data. */
  warnings: string[];
};

/** What the collectors must read so the engine can match `js` and `dom` patterns. */
export type Probes = {
  /** Global paths such as `Shopify` or `jQuery.fn.jquery`. Report only the ones that exist. */
  jsPaths: string[];
  /** Every DOM selector any technology uses. */
  domSelectors: string[];
  /** For selectors whose patterns need more than existence: which text, attributes and properties to read. */
  dom: Record<string, { text?: true; attributes?: string[]; properties?: string[] }>;
};
