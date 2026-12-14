import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { maskSecrets } from '../lib/mask-secrets.ts';

// Built at runtime so this file itself contains no token-shaped strings.
const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'abcDEF123_-x'].join('.');

test.each([
  ['mapbox', `pk.${jwt.slice(0, 40)}.${'a'.repeat(22)}`],
  ['jwt', jwt],
  ['aws', `AKIA${'A'.repeat(16)}`],
  ['google', `AIza${'b'.repeat(35)}`],
  ['stripe', `sk_live_${'c'.repeat(24)}`],
  ['github', `ghp_${'d'.repeat(36)}`],
])('masks a %s token', (_, token) => {
  const out = maskSecrets(`{"key":"${token}","next":1}`);
  expect(out).not.toContain(token);
  expect(out).toContain('…MASKED');
  expect(() => JSON.parse(out)).not.toThrow();
});

test.each([
  ['a token after a JSON escape', `AIza${'b'.repeat(35)}`],
  [
    'a private key',
    ['-----BEGIN', 'RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----'].join(' '),
  ],
])('masks %s inside JSON text', (_, secret) => {
  const out = maskSecrets(JSON.stringify({ scripts: [`\n${secret}`], next: 1 }));
  expect(JSON.parse(out).scripts[0]).not.toContain(secret.slice(7));
  expect(out).toContain('…MASKED');
  expect(JSON.parse(out).next).toBe(1);
});

test('leaves ordinary text alone', () => {
  const s = '<img src="/images/home/desk-magazine.png"> sk-mag pk.example AKIA';
  expect(maskSecrets(s)).toBe(s);
});

test.each(['fixtures', 'vibe-fixtures'])('committed %s hold no unmasked tokens', (sub) => {
  const dir = new URL(`../../packages/engine/test/${sub}/`, import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    expect(maskSecrets(text), f).toBe(text);
  }
});
