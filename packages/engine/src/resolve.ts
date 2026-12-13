// Steps 3–4 of the pipeline (PLAN §6): turn raw hits into the final list of technologies (GS-06).
//
//   hits ─► add confidence per technology (cap 100)
//        ─► expand `implies` (recursive, cycle-safe)          ┐ repeated until nothing changes:
//        ─► drop what another technology `excludes`           │ a dropped technology is "blocked",
//        ─► drop what lacks its `requires` / `requiresCategory`┘ so what it implied disappears too
//        ─► pick the most specific version, attach category names and evidence
import { type Hit, match } from './match.ts';
import type { Detection, FingerprintDb, Signals } from './types.ts';

/** Evidence lines kept per technology. More adds noise, not trust. */
const MAX_EVIDENCE = 10;

type Found = { slug: string; confidence: number; versions: string[]; evidence: string[] };

function addEvidence(f: Found, line: string) {
  if (f.evidence.length < MAX_EVIDENCE && !f.evidence.includes(line)) f.evidence.push(line);
}

/** Sums each technology's hits. Confidence is capped at 100 (two 50% patterns make a sure thing). */
function aggregate(hits: readonly Hit[]): Map<string, Found> {
  const found = new Map<string, Found>();
  for (const h of hits) {
    let f = found.get(h.slug);
    if (!f) {
      f = { slug: h.slug, confidence: 0, versions: [], evidence: [] };
      found.set(h.slug, f);
    }
    f.confidence = Math.min(100, f.confidence + h.confidence);
    if (h.version !== undefined) f.versions.push(h.version);
    addEvidence(f, h.evidence);
  }
  return found;
}

/**
 * Adds everything the found technologies imply, recursively. An implied technology gets
 * min(parent confidence, the implies tag's confidence). Cycles (A implies B implies A) are safe:
 * a technology is only revisited when its confidence went up, and confidence can't pass 100.
 */
function expandImplies(direct: Map<string, Found>, blocked: Set<string>, db: FingerprintDb) {
  const all = new Map<string, Found>();
  for (const [slug, f] of direct) {
    if (!blocked.has(slug))
      all.set(slug, { ...f, versions: [...f.versions], evidence: [...f.evidence] });
  }
  const queue = [...all.keys()];
  while (queue.length > 0) {
    const slug = queue.shift() as string;
    const tech = db.bySlug.get(slug);
    const parent = all.get(slug);
    if (!tech || !parent) continue;
    for (const ref of tech.implies) {
      if (blocked.has(ref.slug)) continue;
      const confidence = Math.min(parent.confidence, ref.confidence);
      let child = all.get(ref.slug);
      if (!child) {
        child = { slug: ref.slug, confidence, versions: [], evidence: [] };
        all.set(ref.slug, child);
        queue.push(ref.slug);
      } else if (confidence > child.confidence) {
        child.confidence = confidence;
        queue.push(ref.slug); // pass the higher confidence on down the chain
      }
      if (ref.version !== undefined && !ref.version.includes('\\'))
        child.versions.push(ref.version);
      addEvidence(child, `implied by ${tech.name}`);
    }
  }
  return all;
}

/**
 * Technologies that a stronger detected technology excludes. Checked strongest first (then by slug),
 * so when two technologies exclude each other the one with more confidence stays.
 */
function excluded(all: Map<string, Found>, db: FingerprintDb): Set<string> {
  const out = new Set<string>();
  const order = [...all.values()].sort(
    (a, b) => b.confidence - a.confidence || (a.slug < b.slug ? -1 : 1),
  );
  for (const f of order) {
    if (out.has(f.slug)) continue;
    for (const ref of db.bySlug.get(f.slug)?.excludes ?? []) {
      if (ref.slug !== f.slug && all.has(ref.slug)) out.add(ref.slug);
    }
  }
  return out;
}

/** Technologies whose `requires` (all listed) or `requiresCategory` (any one of them) isn't met. */
function unmet(all: Map<string, Found>, db: FingerprintDb): Set<string> {
  const out = new Set<string>();
  for (const slug of all.keys()) {
    const tech = db.bySlug.get(slug);
    if (!tech) continue;
    const missing = tech.requires.some((r) => !all.has(r.slug));
    const needsCategory =
      tech.requiresCategory.length > 0 &&
      ![...all.keys()].some(
        (other) =>
          other !== slug &&
          (db.bySlug.get(other)?.categories ?? []).some((c) => tech.requiresCategory.includes(c)),
      );
    if (missing || needsCategory) out.add(slug);
  }
  return out;
}

/**
 * Most specific version wins: more dot-separated parts first (`6.6.1` beats `6`), then the longer
 * string, then the higher version.
 */
export function pickVersion(versions: readonly string[]): string | undefined {
  return [...new Set(versions)].sort(
    (a, b) =>
      b.split('.').length - a.split('.').length ||
      b.length - a.length ||
      b.localeCompare(a, 'en', { numeric: true }),
  )[0];
}

/** Hits → final detections. Exported for tests; most callers want detect(). */
export function resolve(hits: readonly Hit[], db: FingerprintDb): Detection[] {
  const direct = aggregate(hits);
  // `confidence:0` patterns only read a version (upstream uses them that way); alone they prove nothing.
  for (const [slug, f] of direct) if (f.confidence === 0) direct.delete(slug);
  const blocked = new Set<string>();
  let all = expandImplies(direct, blocked, db);
  // Each round blocks at least one more technology, so this ends within (technology count) rounds.
  for (;;) {
    const drop = excluded(all, db);
    if (drop.size === 0) for (const s of unmet(all, db)) drop.add(s);
    if (drop.size === 0) break;
    for (const s of drop) blocked.add(s);
    all = expandImplies(direct, blocked, db);
  }

  const out: Detection[] = [];
  for (const f of all.values()) {
    const tech = db.bySlug.get(f.slug);
    if (!tech || f.confidence === 0) continue; // implied through a `confidence:0` implies tag
    const d: Detection = {
      slug: tech.slug,
      name: tech.name,
      categories: tech.categories.flatMap((id) => {
        const c = db.categories.get(id);
        return c ? [c.name] : [];
      }),
      confidence: f.confidence,
      evidence: f.evidence,
    };
    const version = pickVersion(f.versions);
    if (version !== undefined) d.version = version;
    if (tech.icon) d.icon = tech.icon;
    if (tech.website) d.website = tech.website;
    out.push(d);
  }
  return out.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/**
 * The engine's main entry: signals from a page → technologies with evidence.
 * Never throws on partial signals; a field that wasn't collected simply can't match.
 */
export function detect(signals: Signals, db: FingerprintDb): Detection[] {
  return resolve(match(signals, db), db);
}

/**
 * Groups detections for display: one group per category name, ordered by the category's priority
 * (CMS and Ecommerce before Widgets), then by name. A technology in two categories shows in both.
 */
export function groupByCategory(
  detections: readonly Detection[],
  db: FingerprintDb,
): { category: string; technologies: Detection[] }[] {
  const priority = new Map<string, number>();
  for (const c of db.categories.values())
    priority.set(c.name, Math.min(priority.get(c.name) ?? 99, c.priority));
  const groups = new Map<string, Detection[]>();
  for (const d of detections) {
    for (const c of d.categories.length > 0 ? d.categories : ['Other']) {
      groups.set(c, [...(groups.get(c) ?? []), d]);
    }
  }
  return [...groups]
    .sort(
      ([a], [b]) => (priority.get(a) ?? 99) - (priority.get(b) ?? 99) || a.localeCompare(b, 'en'),
    )
    .map(([category, technologies]) => ({ category, technologies }));
}
