/// <reference types="node" />
// Golden tests (GS-07): detect() on recorded real pages must equal <name>.expected.json.
// `pnpm test:fixtures --update` rewrites the expected files; a human reviews that diff.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { defaultDb } from '../src/fingerprints.ts';
import { detect } from '../src/index.ts';
import type { Signals } from '../src/types.ts';

const dir = new URL('./fixtures/', import.meta.url);
const names = readdirSync(dir)
  .filter((f) => f.endsWith('.signals.json'))
  .map((f) => f.replace('.signals.json', ''))
  .sort();
const load = (name: string): Signals =>
  JSON.parse(readFileSync(new URL(`${name}.signals.json`, dir), 'utf8'));

test.each(names)('%s matches its expected detections', async (name) => {
  const detections = detect(load(name), defaultDb());
  for (const d of detections) expect(d.evidence.length, d.slug).toBeGreaterThan(0);
  const summary = detections.map(({ slug, version, categories }) => ({
    slug,
    version,
    categories,
  }));
  await expect(`${JSON.stringify(summary, null, 2)}\n`).toMatchFileSnapshot(
    `./fixtures/${name}.expected.json`,
  );
});

test('median detect() time is under 50 ms per fixture', () => {
  const db = defaultDb();
  const times = names.map((name) => {
    const signals = load(name);
    const start = performance.now();
    detect(signals, db);
    return performance.now() - start;
  });
  times.sort((a, b) => a - b);
  expect(times.length).toBeGreaterThan(0);
  expect(times[Math.floor(times.length / 2)]).toBeLessThan(50);
});
