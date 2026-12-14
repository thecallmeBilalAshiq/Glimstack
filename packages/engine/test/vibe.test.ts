/// <reference types="node" />
// Vibe score (GS-27): calibrated on 30 AI-built and 30 hand-built real pages (vibe-fixtures/labels.json),
// plus one unit case per clue type. Record fixtures with `node scripts/record-vibe-fixture.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { scoreVibe, type VibeScore } from '../src/analyzers/vibe.ts';
import data from '../src/analyzers/vibe-signals.json' with { type: 'json' };
import { defaultDb } from '../src/fingerprints.ts';
import { detect } from '../src/index.ts';
import type { Detection, Signals } from '../src/types.ts';

const dir = new URL('./vibe-fixtures/', import.meta.url);
const labels: { name: string; url: string; label: 'ai' | 'hand'; source: string }[] = JSON.parse(
  readFileSync(new URL('labels.json', dir), 'utf8'),
);
const load = (name: string): Signals =>
  JSON.parse(readFileSync(new URL(`${name}.signals.json`, dir), 'utf8'));
const scored = labels.map((l) => {
  const s = load(l.name);
  return { ...l, vibe: scoreVibe(s, detect(s, defaultDb())) };
});
const AI_AT = 50; // the "Some signs" band: at or above it we call the page AI-built

/** Every score is explained by its clues: sum of weights, capped at 100, raised to the floor by a builder. */
function expectExplained(v: VibeScore) {
  const sum = v.clues.reduce((n, c) => n + c.weight, 0);
  expect(v.score).toBe(Math.min(100, v.builder ? Math.max(data.builderFloor, sum) : sum));
  if (v.score > 0) expect(v.clues.length).toBeGreaterThan(0);
  if (v.builder) expect(v.score).toBeGreaterThanOrEqual(data.builderFloor);
  expect(v.label).toBe(data.labels.find((l) => v.score >= l.min)?.text);
}

test('labelled set: 30 AI-built and 30 hand-built pages, each with a fixture', () => {
  expect(labels.filter((l) => l.label === 'ai')).toHaveLength(30);
  expect(labels.filter((l) => l.label === 'hand')).toHaveLength(30);
  const files = readdirSync(dir).filter((f) => f.endsWith('.signals.json'));
  expect(files.sort()).toEqual(labels.map((l) => `${l.name}.signals.json`).sort());
});

test('labelled set: at least 80% classified correctly', () => {
  const right = (label: string) =>
    scored.filter((s) => s.label === label && s.vibe.score >= AI_AT === (label === 'ai')).length;
  const ai = right('ai');
  const hand = right('hand');
  // Measured at GS-27: 52/60 (86.7%): AI 22/30, hand 30/30. The misses are custom-domain apps whose only
  // clues are the shared stack, which by design never reaches "Some signs" alone (PLAN §24).
  console.log(`vibe accuracy ${ai + hand}/60 (AI ${ai}/30, hand ${hand}/30)`);
  expect((ai + hand) / labels.length).toBeGreaterThanOrEqual(0.8);
});

test.each(scored.map((s) => [s.name, s.vibe] as const))(
  '%s: score is explained by its clues',
  (_, v) => expectExplained(v),
);

// ---------------------------------------------------------------- unit cases, one per clue type

const page = (s: Partial<Signals>): Signals => ({ url: 'https://example.com/', ...s });
const det = (...slugs: string[]): Detection[] =>
  slugs.map((slug) => ({ slug, name: slug, categories: [], confidence: 100, evidence: [] }));
const types = (v: VibeScore) => v.clues.map((c) => c.type);

test('an empty page has no clues and the lowest label', () => {
  const v = scoreVibe(page({ html: '<html><body><p>Hi</p></body></html>', text: 'Hi' }), []);
  expect(v).toEqual({ score: 0, label: 'No clear signs of AI-built code', clues: [] });
});

test.each<[string, Partial<Signals>, string, Detection[]?]>([
  ['Lovable domain', { url: 'https://my-app.lovable.app/' }, 'Lovable'],
  ['Lovable badge', { html: '<aside id="lovable-badge" role="complementary"></aside>' }, 'Lovable'],
  ['Lovable author meta', { meta: { author: ['Lovable'] } }, 'Lovable'],
  ['Lovable (engine detection)', {}, 'Lovable', det('lovable')],
  ['Bolt domain', { url: 'https://my-app-x1y2.bolt.host/' }, 'Bolt'],
  ['Bolt badge script', { scriptSrc: ['https://bolt.new/badge.js?s=abc'] }, 'Bolt'],
  ['Bolt header', { headers: { 'x-powered-by': 'Bolt.new' } }, 'Bolt'],
  ['v0 generator', { meta: { generator: ['v0.app'] } }, 'v0'],
  ['v0 project domain', { url: 'https://v0-my-app.vercel.app/' }, 'v0'],
  ['Base44 domain', { url: 'https://my-app.base44.app/' }, 'Base44'],
  ['Base44 media', { meta: { 'og:image': ['https://media.base44.com/images/x.png'] } }, 'Base44'],
  ['Replit domain', { url: 'https://my-app.replit.app/' }, 'Replit'],
  [
    'Emergent script',
    { scriptSrc: ['https://assets.emergent.sh/scripts/emergent-main.js'] },
    'Emergent',
  ],
  ['Anything domain', { url: 'https://my-app.created.app/' }, 'Anything (Create)'],
])('builder fingerprint alone scores at least 80: %s', (_, s, builder, detections = []) => {
  const v = scoreVibe(page(s), detections);
  expect(v.builder).toBe(builder);
  expect(v.score).toBeGreaterThanOrEqual(80);
  expect(v.label).toBe('Strong signs of AI-built code');
  expect(types(v)).toContain('builder');
  expectExplained(v);
});

test('a lookalike domain is not a builder fingerprint', () => {
  for (const url of ['https://lovable.app.example.com/', 'https://notv0-app.vercel.app/'])
    expect(scoreVibe(page({ url }), []).builder).toBeUndefined();
});

test.each<[string, Partial<Signals>, string]>([
  ['Vite favicon', { html: '<link rel="icon" type="image/svg+xml" href="/vite.svg">' }, 'leftover'],
  ['starter title', { html: '<head><title>Vite + React + TS</title></head>' }, 'leftover'],
  ['starter description', { meta: { description: ['Lovable Generated Project'] } }, 'leftover'],
  [
    'placeholder text',
    { text: 'Welcome to Your Blank App\nStart building your amazing project here!' },
    'leftover',
  ],
  ['Netlify auto name', { url: 'https://glittery-blini-4413ef.netlify.app/' }, 'leftover'],
  [
    'empty #root shell',
    { html: '<body>\n<div id="root"><main>x</main></div></body>' },
    'client-only',
  ],
  ['marketing copy', { text: 'Elevate your workflow with seamless sync.' }, 'copy'],
  ['placeholder testimonial', { text: '"Great!" Sarah Johnson, CEO' }, 'copy'],
  [
    'emoji-led list',
    { text: '🚀 Fast\nShip today\n✨ Pretty\nLooks good\n🔒 Safe\nLocked down\n' },
    'copy',
  ],
  ['lorem ipsum', { text: 'Lorem ipsum dolor sit amet' }, 'dev'],
  ['TODO comment', { html: '<div><!-- TODO: Add your logic here --></div>' }, 'dev'],
  ['inline source map', { html: '<script>x()\n//# sourceMappingURL=app.js.map</script>' }, 'dev'],
])('%s gives a %s clue with no builder', (_, s, type) => {
  const v = scoreVibe(page(s), []);
  expect(types(v)).toEqual([type]);
  expect(v.builder).toBeUndefined();
  expect(v.score).toBeGreaterThan(0);
  expect(v.score).toBeLessThan(80);
  expectExplained(v);
});

test('copy clues name the phrases, capped; testimonial names are not repeated', () => {
  const v = scoreVibe(
    page({ text: 'Elevate your team. Seamless. Effortless. Unleash it. Cutting-edge. Sarah Chen' }),
    [],
  );
  const copy = v.clues.find((c) => c.what.startsWith('generic marketing copy'));
  expect(copy?.weight).toBe(15);
  expect(copy?.what).toContain('"elevate your"');
  expect(v.clues.map((c) => c.what).join()).not.toMatch(/sarah/i);
});

test('the AI default stack counts only as a set, and never reaches "Some signs" alone', () => {
  const html =
    '<body><div id="app" class="min-h-screen bg-background" data-radix-popper-content-wrapper><svg class="lucide"></svg></div><section aria-label="Notifications alt+T"></section></body>';
  const full = scoreVibe(
    page({ html, xhr: ['abc.supabase.co'], scriptSrc: ['https://x.com/assets/index-AbCd1234.js'] }),
    det('react'),
  );
  expect(types(full)).toEqual(['stack']);
  expect(full.clues[0]?.what).toBe(
    'AI default stack: Vite + React + Tailwind + shadcn/ui + lucide + Supabase + sonner',
  );
  expect(full.score).toBe(data.stack.cap);
  expect(full.score).toBeLessThan(AI_AT);
  // Two parts are not a set.
  expect(scoreVibe(page({}), det('react', 'vite')).clues).toEqual([]);
});

test('clues add up, capped at 100', () => {
  const v = scoreVibe(
    page({
      url: 'https://my-app.lovable.app/',
      html: '<head><title>Vite + React + TS</title><link rel="icon" href="/vite.svg"></head>',
    }),
    [],
  );
  expect(v.score).toBe(100);
  expectExplained(v);
});

test('html clues stay linear on a hostile page of unclosed tags (was tens of seconds)', () => {
  const start = Date.now();
  for (const tag of ['<link ', '<!--', '<body><noscript>', '<title'])
    scoreVibe({ url: 'https://a.com/', html: tag.repeat(100_000) }, []);
  expect(Date.now() - start).toBeLessThan(1000);
});
