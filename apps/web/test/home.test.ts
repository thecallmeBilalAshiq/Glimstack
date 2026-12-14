// The home page logo strip and "Developed by" cards.
import { defaultDb } from '@glimstack/engine/fingerprints';
import { expect, test } from 'vitest';
import { MARQUEE } from '../app/page.tsx';
import { TEAM } from '../lib/site.ts';

test('every logo in the marquee is a real fingerprint with an icon (none is silently dropped)', () => {
  const missing = MARQUEE.filter((slug) => !defaultDb().bySlug.get(slug)?.icon);
  expect(missing).toEqual([]);
});

test('both developers link to GitHub, LinkedIn and a portfolio over https', () => {
  for (const p of TEAM)
    for (const url of [p.github, p.linkedin, p.portfolio]) expect(url).toMatch(/^https:\/\//);
});
