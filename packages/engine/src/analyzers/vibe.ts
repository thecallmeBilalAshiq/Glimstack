// Vibe score (PLAN §24, GS-27): how strongly a page shows clues of being built with AI tools.
// We can't see who wrote the code, only clues, so every score lists the clues behind it.
// Pure like the rest of the engine; all weights and lists live in vibe-signals.json.
import type { Detection, Signals } from '../types.ts';
import data from './vibe-signals.json' with { type: 'json' };

export type VibeClueType = 'builder' | 'leftover' | 'stack' | 'client-only' | 'copy' | 'dev';

export type VibeClue = { type: VibeClueType; what: string; weight: number };

export type VibeScore = {
  /** 0–100. */
  score: number;
  /** Neutral wording from vibe-signals.json (PLAN §24 Fairness, D-013). */
  label: string;
  /** Set when a builder fingerprint was found, e.g. "Lovable". */
  builder?: string;
  clues: VibeClue[];
};

/** The line every UI shows after "Vibe score N%:" (D-013, its exact words), so the popup and the report say the same. */
export const VIBE_LINE: string = data.line;

type Test = { in: string; re: string };
type Clue = { type: string; what: string; weight: number; builder?: string; tests: Test[] };

// `u` for \p{…} in the emoji-list test, `m` so ^ matches line starts in visible text.
const compiled = new Map<string, RegExp>();
function regex(re: string): RegExp {
  let r = compiled.get(re);
  if (!r) {
    r = new RegExp(re, 'imu');
    compiled.set(re, r);
  }
  return r;
}

// shortcut: Signals.html is the rendered DOM, so the client-only clue sees a body that starts with #root, not an
// empty raw response; upgrade when collectors also keep the raw HTML.
/** The values a test reads. `URL` isn't in the engine's lib (no browser or Node APIs), so host is parsed by hand. */
function field(s: Signals, slugs: string[], name: string): string[] {
  const [kind, key = ''] = name.split(/:(.*)/);
  switch (kind) {
    case 'host':
      return [/^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(s.url)?.[1]?.toLowerCase() ?? ''];
    case 'title':
      return [/<title[^<>]*>([^<]*)<\/title>/i.exec(s.html ?? '')?.[1] ?? ''];
    case 'html':
    case 'text':
    case 'css':
      return [s[kind] ?? ''];
    case 'scriptSrc':
    case 'xhr':
      return s[kind] ?? [];
    case 'detect':
      return slugs;
    case 'meta':
      return s.meta?.[key] ?? [];
    case 'header': {
      const v = s.headers?.[key];
      return v === undefined ? [] : [v];
    }
    default:
      return [];
  }
}

const hit = (s: Signals, slugs: string[], tests: Test[]) =>
  tests.some((t) => field(s, slugs, t.in).some((v) => regex(t.re).test(v)));

export function scoreVibe(signals: Signals, detections: readonly Detection[]): VibeScore {
  const slugs = detections.map((d) => d.slug);
  const clues: VibeClue[] = [];
  let builder: string | undefined;

  for (const c of data.clues as Clue[]) {
    if (!hit(signals, slugs, c.tests)) continue;
    clues.push({ type: c.type as VibeClueType, what: c.what, weight: c.weight });
    builder ??= c.builder;
  }

  const text = (signals.text ?? '').toLowerCase();
  for (const p of data.phrases) {
    const found = p.list.filter((x) => text.includes(x));
    if (found.length === 0) continue;
    // Name the phrases for copy and filler, but not placeholder person names (company data only).
    const what = p.what.includes('names') ? p.what : `${p.what}: "${found.join('", "')}"`;
    clues.push({
      type: p.type as VibeClueType,
      what,
      weight: Math.min(p.cap, found.length * p.weight),
    });
  }

  // Common with human developers too, so it counts only as a set and stays below "Some signs" alone.
  const parts = data.stack.parts.filter((p) => hit(signals, slugs, p.tests));
  if (parts.length >= data.stack.min) {
    const weight = Math.min(
      data.stack.cap,
      parts.reduce((n, p) => n + p.weight, 0),
    );
    clues.push({
      type: 'stack',
      what: `${data.stack.what}: ${parts.map((p) => p.name).join(' + ')}`,
      weight,
    });
  }

  const sum = clues.reduce((n, c) => n + c.weight, 0);
  // A builder fingerprint on its own means at least builderFloor (PLAN §24), whatever the JSON weights say.
  const score = Math.min(100, builder ? Math.max(data.builderFloor, sum) : sum);
  const label = data.labels.find((l) => score >= l.min)?.text ?? '';
  return { score, label, ...(builder && { builder }), clues };
}
