// The A–Z report a scan produces (PLAN §8). Pure types: the scanner fills it, web renders it (D-008).
import type { Grade } from './analyzers/grade.ts';

/** Bump when the shape changes in a way old readers can't handle. Stored inside every report. */
export const REPORT_VERSION = 1;

/** Report sections, by their PLAN §8 letter. P (stack history) comes from the database, not the scan. */
export const SECTION_IDS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'Q', // vibe score (GS-28); older reports lack it
  'R',
  'S',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/**
 * One section's outcome. `unavailable`: the collector failed or timed out. `blocked`: the site refused
 * us (e.g. a bot challenge), which we never try to get past (PLAN §9).
 */
export type Section<T = unknown> =
  | { status: 'ok'; data: T }
  | { status: 'unavailable' | 'blocked'; reason: string };

export type Report = {
  reportVersion: typeof REPORT_VERSION;
  /** The normalized URL that was scanned. */
  url: string;
  engineVersion: string;
  fingerprintsVersion: string;
  startedAt: string;
  finishedAt: string;
  sections: Partial<Record<SectionId, Section>>;
  /** Overall A–F grade, set by the scanner (GS-33). Older reports lack it: web grades them on the fly. */
  grade?: Grade;
};
