// Public API of @glimstack/engine. Pure TypeScript: no I/O, no Node or browser APIs, so the
// extension (in the browser) and the scanner (in Node) run the exact same detection code (D-002).
//
// The fingerprint data itself is a separate entry, `@glimstack/engine/fingerprints`, so code that
// only needs types or helpers doesn't bundle 4 MB of JSON.
import source from '../fingerprints/upstream/source.json' with { type: 'json' };

/** Stored with every scan (PLAN §10 `engine_version`). Keep in step with package.json (a test checks). */
export const ENGINE_VERSION = '0.1.0';

/** The pinned enthec/webappanalyzer commit the bundled fingerprints come from (see fingerprints/SOURCE.md). */
export const FINGERPRINTS_VERSION: string = source.commit;

export {
  type Grade,
  gradeReport,
  olderThan,
  type SubScore,
  type SubScoreId,
} from './analyzers/grade.ts';
export * from './analyzers/security.ts';
export {
  scoreVibe,
  VIBE_LINE,
  type VibeClue,
  type VibeClueType,
  type VibeScore,
} from './analyzers/vibe.ts';
export { loadDb, slugify } from './db.ts';
export { CAPS, getProbes, type Hit, match } from './match.ts';
export { parsePattern, resolveVersion, splitTags } from './patterns.ts';
export {
  REPORT_VERSION,
  type Report,
  SECTION_IDS,
  type Section,
  type SectionId,
} from './report.ts';
export { detect, groupByCategory, pickVersion, resolve } from './resolve.ts';
export type * from './types.ts';
