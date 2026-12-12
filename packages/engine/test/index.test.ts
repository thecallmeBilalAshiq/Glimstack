import { expect, test } from 'vitest';
import pkg from '../package.json' with { type: 'json' };
import { ENGINE_VERSION } from '../src/index.ts';

test('ENGINE_VERSION matches the package version', () => {
  expect(ENGINE_VERSION).toBe(pkg.version);
});
