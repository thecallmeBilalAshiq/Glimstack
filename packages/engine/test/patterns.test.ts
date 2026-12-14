import { describe, expect, test } from 'vitest';
import { parsePattern, requiredLiterals, resolveVersion, splitTags } from '../src/patterns.ts';

/** Runs a pattern against input and resolves its version, the way the matcher does. */
function versionOf(raw: string, input: string): string | undefined {
  const p = parsePattern(raw, 'test', []);
  const m = p?.regex.exec(input);
  if (!p || !m || p.version === undefined) return undefined;
  return resolveVersion(p.version, m);
}

describe('parsePattern', () => {
  test('a plain regex gets confidence 100 and no version', () => {
    const p = parsePattern('jquery', 'test', []);
    expect(p).toMatchObject({ source: 'jquery', confidence: 100 });
    expect(p).not.toHaveProperty('version');
  });

  test('reads version and confidence tags in any order', () => {
    expect(parsePattern('a(\\d)\\;version:\\1\\;confidence:50', 't', [])).toMatchObject({
      version: '\\1',
      confidence: 50,
    });
    expect(parsePattern('a\\;confidence:25\\;version:6', 't', [])).toMatchObject({
      version: '6',
      confidence: 25,
    });
  });

  test('is case-insensitive', () => {
    expect(parsePattern('WordPress', 't', [])?.regex.test('powered by wordpress')).toBe(true);
  });

  test('an empty regex matches anything ("exists")', () => {
    expect(parsePattern('', 't', [])?.regex.test('whatever')).toBe(true);
  });

  test('clamps confidence to 0–100 and ignores junk', () => {
    expect(parsePattern('a\\;confidence:250', 't', [])?.confidence).toBe(100);
    expect(parsePattern('a\\;confidence:abc', 't', [])?.confidence).toBe(100);
    expect(parsePattern('a\\;nonsense', 't', [])?.confidence).toBe(100);
  });

  test('an invalid regex returns null and adds a warning instead of throwing', () => {
    const warnings: string[] = [];
    expect(parsePattern('a(b', 'Example: html', warnings)).toBeNull();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Example: html: invalid regex "a(b"');
  });
});

describe('version forms (every form upstream uses)', () => {
  test.each([
    ['\\1', 'jquery-(\\d[\\d.]*)\\.js\\;version:\\1', 'jquery-3.7.1.js', '3.7.1'],
    ['\\1?a:b, group matched', 'ver(\\d)?x\\;version:\\1?2.0:1.0', 'ver5x', '2.0'],
    ['\\1?a:b, group missing', 'ver(\\d)?x\\;version:\\1?2.0:1.0', 'verx', '1.0'],
    ['\\1?:b, group matched', 'app(-next)?\\;version:\\1?:legacy', 'app-next', undefined],
    ['\\1?:b, group missing', 'app(-next)?\\;version:\\1?:legacy', 'app', 'legacy'],
    ['foo\\1', 'magento/(\\d)\\;version:2.\\1', 'magento/4', '2.4'],
    ['\\1.\\2', 'v(\\d+)_(\\d+)\\;version:\\1.\\2', 'v6_6', '6.6'],
    ['literal', 'gutenberg\\;version:6', 'gutenberg', '6'],
    ['no version', 'react', 'react', undefined],
    ['group did not take part', 'drupal(?: (\\d+))?\\;version:\\1', 'drupal', undefined],
  ])('%s', (_form, raw, input, expected) => {
    expect(versionOf(raw, input)).toBe(expected);
  });

  test('versions longer than 32 characters are dropped (they come from page content)', () => {
    expect(versionOf('v=(.+)\\;version:\\1', `v=${'9'.repeat(40)}`)).toBeUndefined();
  });

  test('\\1 never eats the start of \\10', () => {
    const m = ['all', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'ten'];
    expect(resolveVersion('\\10-\\1', m)).toBe('ten-1');
  });
});

describe('splitTags', () => {
  test('works for implies names, including ones that are not valid regexes', () => {
    expect(splitTags('PHP\\;confidence:75')).toEqual({ head: 'PHP', confidence: 75 });
    expect(splitTags('Magento\\;version:2')).toEqual({
      head: 'Magento',
      version: '2',
      confidence: 100,
    });
    expect(splitTags('C++')).toEqual({ head: 'C++', confidence: 100 });
  });
});

describe('requiredLiterals', () => {
  test.each([
    ['wp-content/themes', ['wp-content/themes']],
    ['/wp-includes/js/jquery\\.js', ['/wp-includes/js/jquery.js']],
    ['Shopify\\.theme', ['shopify.theme']],
    ['cdn\\.shopify\\.com/s/files/([\\d.]+)', ['cdn.shopify.com/s/files/']],
    ['jquery-?([\\d.]+)\\.min\\.js', ['.min.js']], // `-` is optional, so the run stops before it
    ['react(?:-dom)?\\.production', ['.production']],
    ['https?://ab', ['://ab']],
    ['ab+cd', ['ab']],
    ['x{2}abc', ['abc']],
    ['[a-z]+wix\\d', ['wix']],
    ['^nginx(?:/([\\d.]+))?', ['nginx']],
    ['caf\u00e9-bar', ['-bar']], // non-ASCII never joins a run
    ['foo|barbaz', ['foo', 'barbaz']],
    ['<[^>]+class="(?:uk-container|uk-section)', ['uk-container', 'uk-section']],
    ['<[^>]+(?:id|class)="livefyre', ['="livefyre']],
    ['a[|]bcd', ['bcd']], // `|` inside a class is not an alternation
    ['ab\\|cd', ['ab|cd']],
    ['(?:<title>SQL Buddy</title>|onclick="side)', ['<title>sql buddy</title>', 'onclick="side']],
    ['<[^>]{1,512}\\bwire:', ['wire:']], // the `{1,512}` count is not text (Livewire)
    ['ab{12}', ['a']],
    ['\\x41bc', ['bc']], // `\x41` is "A", not "41"
    ['\\u0041bcd', ['bcd']],
    ['(a)\\12bc', ['bc']],
  ])('%s → %j', (source, literals) => {
    expect(requiredLiterals(source)).toEqual(literals);
  });

  test.each(['', 'a|', '(?:abc)?', '(?=abc)', '[abc]', '\\d+', '.*', 'abc|\\d', '[a-f0-9]{32}'])(
    '%s has no required literal',
    (source) => {
      expect(requiredLiterals(source)).toBeUndefined();
    },
  );

  test.each([
    ['<[^>]{1,512}\\bwire:', '<div wire:id="x">'],
    ['^[a-fA-F0-9]{32}$', '0123456789abcdef0123456789abcdef'],
    ['\\x41bc', 'Abc'],
  ])('%s: the prefilter keeps a value the regex matches (%s)', (source, value) => {
    const p = parsePattern(source, 't', []);
    expect(p?.regex.test(value)).toBe(true);
    expect(p?.literals?.some((l) => value.toLowerCase().includes(l)) ?? true).toBe(true);
  });

  test('a case-insensitive match still passes the lowercase prefilter', () => {
    const p = parsePattern('Powered by EXAMPLE CMS', 't', []);
    const value = 'xx POWERED BY example cms xx';
    expect(p?.regex.test(value)).toBe(true);
    expect(p?.literals?.some((l) => value.toLowerCase().includes(l))).toBe(true);
  });
});
