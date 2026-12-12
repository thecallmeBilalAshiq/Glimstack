import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { syncFingerprints } from '../update-fingerprints.ts';

const META = {
  repo: 'enthec/webappanalyzer',
  commit: 'a'.repeat(40),
  date: '2026-12-10T08:36:32Z',
};
let src: string;
let dest: string;

async function write(path: string, content: string | Uint8Array) {
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, content);
}

/** sha256 of every file under dir, keyed by relative path: equal maps mean no git diff. */
async function snapshot(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out[relative(dir, path)] = createHash('sha256')
      .update(await readFile(path))
      .digest('hex');
  }
  return out;
}

beforeEach(async () => {
  const root = await mkdtemp(join(tmpdir(), 'fp-test-'));
  src = join(root, 'src-checkout');
  dest = join(root, 'fingerprints');
  await write(join(src, 'src/technologies/a.json'), '{"Apache":{"cats":[22]}}\n');
  await write(join(src, 'src/technologies/_.json'), '{}\n');
  await write(join(src, 'src/categories.json'), '{"22":{"name":"Web servers"}}\n');
  await write(join(src, 'src/groups.json'), '{}\n');
  await write(join(src, 'LICENSE'), 'GNU GENERAL PUBLIC LICENSE\n');
  await write(join(src, 'src/images/icons/Small.svg'), '<svg/>');
  await write(join(src, 'src/images/icons/Huge.svg'), new Uint8Array(200));
  await write(join(src, 'README.md'), 'not copied');
});

test('copies technologies, categories, groups, LICENSE and icons under the size cap', async () => {
  const stats = await syncFingerprints(src, dest, META, 100);
  expect(stats).toEqual({ technologies: 2, iconsKept: 1, iconsDropped: 1 });
  expect(Object.keys(await snapshot(dest)).sort()).toEqual([
    'SOURCE.md',
    'upstream/LICENSE',
    'upstream/categories.json',
    'upstream/groups.json',
    'upstream/icons/Small.svg',
    'upstream/source.json',
    'upstream/technologies/_.json',
    'upstream/technologies/a.json',
  ]);
  expect(await readFile(join(dest, 'upstream/technologies/a.json'), 'utf8')).toBe(
    '{"Apache":{"cats":[22]}}\n',
  );
});

test('SOURCE.md and source.json name the pinned commit', async () => {
  await syncFingerprints(src, dest, META, 100);
  expect(await readFile(join(dest, 'SOURCE.md'), 'utf8')).toContain(META.commit);
  const source = JSON.parse(await readFile(join(dest, 'upstream/source.json'), 'utf8'));
  expect(source).toMatchObject({ commit: META.commit, date: META.date, license: 'GPL-3.0' });
});

test('running twice with the same input changes nothing', async () => {
  await syncFingerprints(src, dest, META, 100);
  const first = await snapshot(dest);
  await syncFingerprints(src, dest, META, 100);
  expect(await snapshot(dest)).toEqual(first);
});

test('files deleted upstream are deleted here, and custom/ is left alone', async () => {
  await write(join(dest, 'upstream/technologies/old.json'), '{}');
  await write(join(dest, 'custom/technologies.json'), '{"Mine":{}}');
  await syncFingerprints(src, dest, META, 100);
  const files = Object.keys(await snapshot(dest));
  expect(files).not.toContain('upstream/technologies/old.json');
  expect(files).toContain('custom/technologies.json');
});
