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
  return version === undefined
    ? { source: raw, regex: compiled, confidence }
    : { source: raw, regex: compiled, version, confidence };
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
