import { expect, test } from 'vitest';
import source from '../fingerprints/upstream/source.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import * as engine from '../src/index.ts';

test('ENGINE_VERSION matches the package version', () => {
  expect(engine.ENGINE_VERSION).toBe(pkg.version);
});

test('FINGERPRINTS_VERSION is the pinned upstream commit', () => {
  expect(engine.FINGERPRINTS_VERSION).toBe(source.commit);
  expect(engine.FINGERPRINTS_VERSION).toMatch(/^[0-9a-f]{40}$/);
});

test('the public API exports detect, getProbes and the version constants', () => {
  for (const name of [
    'detect',
    'getProbes',
    'loadDb',
    'groupByCategory',
    'ENGINE_VERSION',
    'FINGERPRINTS_VERSION',
  ]) {
    expect(engine).toHaveProperty(name);
  }
});
