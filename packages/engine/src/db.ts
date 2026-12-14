// Turns raw fingerprint JSON (upstream + custom) into a compiled FingerprintDb (GS-04).
// Pure: it takes already-parsed JSON objects and never reads files.
//
// Bad data never throws. Every skipped item becomes a line in `db.warnings`:
// invalid regexes, duplicate slugs, and implies/excludes/requires that point at unknown technologies.
import { parsePatterns, splitTags } from './patterns.ts';
import type {
  Category,
  DomPattern,
  FingerprintDb,
  KeyedPatterns,
  OneOrMany,
  RawDomSpec,
  RawFingerprints,
  RawTechnology,
  Technology,
  TechRef,
} from './types.ts';

/**
 * URL-safe ID for a technology: lowercase, every character other than a–z, 0–9 and "-" becomes "-",
 * runs of "-" collapse. Same rule upstream tooling uses, so slugs match theirs.
 * Names with no ASCII letters at all fall back to a stable hex form of the name.
 */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
  if (slug !== '') return slug;
  return `x-${[...name].map((c) => (c.codePointAt(0) ?? 0).toString(16)).join('-')}`;
}

const toArray = <T>(v: OneOrMany<T> | undefined): T[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

/** Characters that mean upstream wrote a key (cookie name, header name …) as a regex, not a literal. */
const REGEX_KEY = /[\\^$*+?()[\]{}|]/;

function keyed(
  obj: Record<string, OneOrMany<string>> | undefined,
  where: string,
  warnings: string[],
  lowercase: boolean,
): KeyedPatterns[] {
  if (!obj) return [];
  const out: KeyedPatterns[] = [];
  for (const [rawKey, value] of Object.entries(obj)) {
    // A leading `(?i)` (WebSphere's "(?i)ltpatoken") is a syntax error in JS; keys match case-insensitively anyway.
    const trimmed = rawKey.trim().replace(/^\(\?i\)/, '');
    const key = lowercase ? trimmed.toLowerCase() : trimmed;
    const patterns = parsePatterns(toArray(value), `${where} ${key}`, warnings);
    if (patterns.length === 0) continue;
    const entry: KeyedPatterns = { key, patterns };
    if (REGEX_KEY.test(key)) {
      try {
        entry.keyRegex = new RegExp(`^(?:${key})$`, 'i');
      } catch {
        warnings.push(`${where}: invalid key regex ${JSON.stringify(key)}, matched literally`);
      }
    }
    out.push(entry);
  }
  return out;
}

function domPatterns(raw: RawTechnology['dom'], where: string, warnings: string[]): DomPattern[] {
  if (raw === undefined) return [];
  if (typeof raw === 'string' || Array.isArray(raw)) {
    return toArray(raw).map((selector) => ({
      selector,
      exists: true,
      text: [],
      attributes: [],
      properties: [],
    }));
  }
  return Object.entries(raw).map(([selector, spec]: [string, RawDomSpec]) => ({
    selector,
    exists: spec.exists !== undefined,
    text: spec.text === undefined ? [] : parsePatterns([spec.text], `${where} dom text`, warnings),
    attributes: keyed(spec.attributes, `${where} dom attribute`, warnings, false),
    properties: keyed(spec.properties, `${where} dom property`, warnings, false),
  }));
}

/** Parses `Name\;confidence:50\;version:2` (implies may carry tags). Slug resolution is checked later. */
function refs(raw: OneOrMany<string> | undefined): TechRef[] {
  return toArray(raw).flatMap((r) => {
    const { head, version, confidence } = splitTags(r);
    const name = head.trim();
    if (name === '') return [];
    const ref: TechRef = { slug: slugify(name), name, confidence };
    if (version !== undefined) ref.version = version;
    return [ref];
  });
}

function compile(name: string, slug: string, raw: RawTechnology, warnings: string[]): Technology {
  const w = `${name}:`;
  const list = (field: keyof RawTechnology) =>
    parsePatterns(toArray(raw[field] as OneOrMany<string> | undefined), `${w} ${field}`, warnings);
  const tech: Technology = {
    slug,
    name,
    categories: toArray(raw.cats),
    url: list('url'),
    // `[^>]` → `[^<>]`: on a page of unclosed tags (`<link <link …`) a `<link[^>]+x` pattern rescans to the end
    // from every start, quadratic (68 s on 200 KB). Serialized HTML escapes < in attribute values, so no match is lost.
    html: parsePatterns(
      toArray(raw.html).map((r) => r.replace(/(?<!\\)\[\^>/g, '[^<>')),
      `${w} html`,
      warnings,
    ),
    text: list('text'),
    css: list('css'),
    robots: list('robots'),
    scripts: list('scripts'),
    scriptSrc: list('scriptSrc'),
    xhr: list('xhr'),
    certIssuer: list('certIssuer'),
    headers: keyed(raw.headers, `${w} header`, warnings, true),
    cookies: keyed(raw.cookies, `${w} cookie`, warnings, true),
    meta: keyed(raw.meta, `${w} meta`, warnings, true),
    js: keyed(raw.js, `${w} js`, warnings, false),
    dns: keyed(raw.dns, `${w} dns`, warnings, true),
    dom: domPatterns(raw.dom, w, warnings),
    implies: refs(raw.implies),
    excludes: refs(raw.excludes),
    requires: refs(raw.requires),
    requiresCategory: toArray(raw.requiresCategory),
  };
  if (raw.website) tech.website = raw.website;
  if (raw.icon) tech.icon = raw.icon;
  if (raw.description) tech.description = raw.description;
  return tech;
}

/**
 * Merges upstream files (in order) and custom entries, then compiles every technology.
 * - Upstream duplicates by slug (8 exist, e.g. "FastSpring" and "Fastspring"): the first one wins.
 * - A custom entry replaces the upstream entry with the same slug, whole (fields are not merged).
 */
export function loadDb(raw: RawFingerprints): FingerprintDb {
  const warnings: string[] = [];

  const categories = new Map<number, Category>();
  for (const [id, c] of Object.entries(raw.categories)) {
    categories.set(Number(id), { id: Number(id), name: c.name, priority: c.priority ?? 99 });
  }

  // Map, not a plain object: upstream has a technology named "Constructor", and JSON keys can be "__proto__".
  const merged = new Map<string, { name: string; raw: RawTechnology }>();
  for (const file of raw.technologies) {
    for (const [name, tech] of Object.entries(file)) {
      const slug = slugify(name);
      const existing = merged.get(slug);
      if (existing) {
        warnings.push(`duplicate slug "${slug}": kept "${existing.name}", skipped "${name}"`);
        continue;
      }
      merged.set(slug, { name, raw: tech });
    }
  }
  for (const [name, tech] of Object.entries(raw.custom ?? {})) {
    merged.set(slugify(name), { name, raw: tech });
  }

  const technologies = [...merged.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([slug, { name, raw: tech }]) => compile(name, slug, tech, warnings));
  const bySlug = new Map(technologies.map((t) => [t.slug, t]));

  for (const tech of technologies) {
    for (const field of ['implies', 'excludes', 'requires'] as const) {
      tech[field] = tech[field].filter((ref) => {
        if (bySlug.has(ref.slug)) return true;
        warnings.push(`${tech.name}: ${field} unknown technology "${ref.name}", ignored`);
        return false;
      });
    }
  }

  return { technologies, bySlug, categories, warnings };
}
