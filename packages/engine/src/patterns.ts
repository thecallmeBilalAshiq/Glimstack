// Parses upstream pattern strings and fills in version templates (PLAN §6 step 1).
//
// Upstream syntax: `regex\;version:\1\;confidence:50`. The parts are separated by a literal
// backslash-semicolon. The regex has no flags and is always case-insensitive.
import type { Pattern } from './types.ts';

const TAG_SEPARATOR = '\\;';

/**
 * Splits `head\;version:…\;confidence:…` into its parts. Used for patterns (head is a regex) and for
 * implies/excludes/requires (head is a technology name, e.g. `PHP\;confidence:75`).
 */
export function splitTags(raw: string): { head: string; version?: string; confidence: number } {
  const [head = '', ...tags] = raw.split(TAG_SEPARATOR);
  let version: string | undefined;
  let confidence = 100;
  for (const tag of tags) {
    const colon = tag.indexOf(':');
    if (colon === -1) continue;
    const key = tag.slice(0, colon);
    const value = tag.slice(colon + 1);
    if (key === 'version') version = value;
    else if (key === 'confidence') {
      const n = Number(value);
      if (Number.isFinite(n)) confidence = Math.min(100, Math.max(0, n));
    }
  }
  return version === undefined ? { head, confidence } : { head, version, confidence };
}

/**
 * Parses one pattern string. Returns null (and adds a warning) when the regex doesn't compile, so
 * one broken upstream entry never stops the engine from loading.
 *
 * Regexes are compiled here, once per database load: all ~16k upstream patterns take about 11 ms
 * (measured on the GS-03 pin). V8 still defers the costly code generation to the first match, so
 * this is effectively "compile on first use", and invalid regexes surface at load time (D-023).
 */
export function parsePattern(raw: string, where: string, warnings: string[]): Pattern | null {
  const { head: regex, version, confidence } = splitTags(raw);
  let compiled: RegExp;
  try {
    // No `u` flag: upstream regexes are written for non-unicode mode (e.g. `\-` is used freely).
    compiled = new RegExp(regex, 'i');
  } catch (error) {
    warnings.push(`${where}: invalid regex ${JSON.stringify(regex)} (${(error as Error).message})`);
    return null;
  }
  const p: Pattern = { source: raw, regex: compiled, confidence };
  if (version !== undefined) p.version = version;
  const literals = requiredLiterals(regex);
  if (literals !== undefined) p.literals = literals;
  return p;
}

/** Index of the `]` closing the class that opens at `i`. */
function classEnd(source: string, i: number): number {
  for (i++; i < source.length && source[i] !== ']'; i++) if (source[i] === '\\') i++;
  return i;
}

/** Index of the `)` closing the group that opens at `i`. */
function groupEnd(source: string, i: number): number {
  let depth = 0;
  for (; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') i++;
    else if (c === '[') i = classEnd(source, i);
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return source.length;
}

/** `?`, `*` and `{n,m}` allow zero repeats (`{` is treated as optional to stay safe). */
const optional = (next: string | undefined) => next === '?' || next === '*' || next === '{';

/** A better candidate has longer shortest text, then fewer alternatives. */
const score = (c: string[] | undefined) =>
  c === undefined ? -1 : Math.min(...c.map((s) => s.length)) * 1000 - c.length;

/**
 * Lowercase ASCII texts such that every match of `source` contains at least one of them, or
 * undefined. Conservative: classes, escape classes, lookarounds and optional parts end a run.
 * Safe for the `i` flag without `u`: case folding never maps non-ASCII to ASCII there.
 */
export function requiredLiterals(source: string): string[] | undefined {
  const alternatives: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') i++;
    else if (c === '[') i = classEnd(source, i);
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '|' && depth === 0) {
      alternatives.push(source.slice(start, i));
      start = i + 1;
    }
  }
  if (alternatives.length > 0) {
    alternatives.push(source.slice(start));
    const all: string[] = [];
    for (const a of alternatives) {
      const found = requiredLiterals(a);
      if (found === undefined) return undefined; // this alternative can match without any text
      all.push(...found);
    }
    return [...new Set(all)];
  }

  let best: string[] | undefined;
  const offer = (c: string[]) => {
    if (score(c) > score(best)) best = c;
  };
  let run = '';
  const end = () => {
    if (run) offer([run]);
    run = '';
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i] as string;
    if (c === '(') {
      end();
      const close = groupEnd(source, i);
      const inner = source.slice(i + 1, close);
      // Plain and `(?:` groups only; lookarounds and named groups are skipped.
      if (!optional(source[close + 1]) && (!inner.startsWith('?') || inner.startsWith('?:'))) {
        const found = requiredLiterals(inner.startsWith('?:') ? inner.slice(2) : inner);
        if (found) offer(found);
      }
      i = close;
      continue;
    }
    let lit: string | undefined;
    if (c === '\\') {
      const n = source[++i];
      if (n !== undefined && !/[0-9a-z]/i.test(n)) lit = n;
      // The text after \xHH, \uHHHH, \cX and \12 (octal or backreference) belongs to the escape.
      else if (n !== undefined && /\d/.test(n)) while (/\d/.test(source[i + 1] ?? '')) i++;
      else i += n === 'x' ? 2 : n === 'u' ? 4 : n === 'c' ? 1 : 0;
    } else if (c === '[') i = classEnd(source, i);
    // `{2,5}` is a count, not text.
    else if (c === '{') i = source.includes('}', i) ? source.indexOf('}', i) : source.length;
    else if (!'.^$*+?{}])'.includes(c)) lit = c;
    if (lit === undefined || lit.charCodeAt(0) > 127 || optional(source[i + 1])) {
      end();
      continue;
    }
    run += lit.toLowerCase();
    if (source[i + 1] === '+') end();
  }
  end();
  return best;
}

/** Parses a list of pattern strings, dropping invalid ones. */
export function parsePatterns(
  raw: readonly string[],
  where: string,
  warnings: string[],
): Pattern[] {
  const out: Pattern[] = [];
  for (const r of raw) {
    const p = parsePattern(r, where, warnings);
    if (p) out.push(p);
  }
  return out;
}

/** Longest version string we accept. Versions come from page content, so they are capped. */
const MAX_VERSION_LENGTH = 32;

/**
 * Fills a version template from a regex match. Supported forms (all found upstream):
 * - `\1`          → group 1
 * - `foo\1`       → "foo" + group 1
 * - `\1.\2`       → several groups
 * - `\1?a:b`      → "a" if group 1 matched, else "b"
 * - `\1?:b`       → "" if group 1 matched, else "b"
 * - `6`           → a literal
 * Returns undefined when the result is empty or longer than 32 characters.
 */
export function resolveVersion(
  template: string,
  match: ArrayLike<string | undefined>,
): string | undefined {
  let out = template;
  // Highest group first, so `\1` never eats the start of a `\10`.
  for (let i = match.length - 1; i >= 0; i--) {
    const group = match[i];
    const ternary = new RegExp(`\\\\${i}\\?([^:]*):(.*)$`).exec(out);
    if (ternary) out = out.replace(ternary[0], group ? (ternary[1] ?? '') : (ternary[2] ?? ''));
    out = out.replaceAll(`\\${i}`, group ?? '');
  }
  out = out.trim();
  if (out === '' || out.length > MAX_VERSION_LENGTH) return undefined;
  return out;
}
