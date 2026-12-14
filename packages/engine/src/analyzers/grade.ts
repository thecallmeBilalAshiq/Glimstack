// Overall A–F grade (PLAN §23, GS-33): five sub-scores, each 0–100 with the reasons behind it, weighted
// by grade-config.json. A sub-score whose section is missing is left out, the others are re-weighted, and
// the grade's `note` says so. The letter uses section H's boundaries (gradeFor: A ≥ 90, B ≥ 75, C ≥ 60,
// D ≥ 45, E ≥ 25, F below), so one scale runs through the whole report.
//
// Rubric (each sub-score starts at 100, never below 0):
//   Security     R: minus severityPenalty per finding (withheld criticals count as critical).
//                No R (older reports) → section H's header score.
//   Performance  J: the PageSpeed score when the scanner had a key. Otherwise load time, page weight,
//                requests and third-party share: past "good" costs half the penalty, past "poor" all of it.
//   SEO          I: a penalty for each missing basic (title 20, description 15, one H1 15, canonical 10,
//                indexable 15, robots.txt 5, sitemap 10, Open Graph 5, JSON-LD 5).
//   Privacy      K: −5 per tracker (max 30), −10 per tracking cookie set before consent (max 40),
//                −15 for trackers with no consent banner.
//   Freshness    A: −10 per library below minimumVersion or end of life (max 40). R: −15 per library
//                with known vulnerabilities (max 60). G: −40 expired certificate, −15 under 14 days left.
//                Measured whenever A is.
import type { Report, Section, SectionId } from '../report.ts';
import type { Performance } from '../sections/performance.ts';
import type { Privacy } from '../sections/privacy.ts';
import { gradeFor, type SecurityHeaders } from '../sections/security-headers.ts';
import type { Seo } from '../sections/seo.ts';
import type { Detection } from '../types.ts';
import config from './grade-config.json' with { type: 'json' };
import { SEVERITIES, type Security } from './security.ts';

export type SubScoreId = keyof typeof config.weights;
export type SubScore = {
  id: SubScoreId;
  label: string;
  weight: number;
  /** null = not measured in this scan; it then doesn't count toward the grade. */
  score: number | null;
  reasons: string[];
};
export type Grade = {
  /** null when no sub-score could be measured. */
  letter: SecurityHeaders['grade'] | null;
  score: number | null;
  subScores: SubScore[];
  /** Says which sub-scores were weighted out. */
  note?: string;
};

type Sections = Report['sections'];
type Scored = { score: number; reasons: string[] } | null;

const LABELS: Record<SubScoreId, string> = {
  security: 'Security',
  performance: 'Performance',
  seo: 'SEO',
  privacy: 'Privacy',
  freshness: 'Freshness',
};

// Stored reports are old JSON: read every field loosely.
const ok = <T>(s: Sections, id: SectionId): Partial<T> | null => {
  const section: Section | undefined = s[id];
  return section?.status === 'ok' && section.data && typeof section.data === 'object'
    ? (section.data as Partial<T>)
    : null;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 100 minus penalties, each with its reason; `clean` is the reason when nothing was taken. */
function tally() {
  let score = 100;
  const reasons: string[] = [];
  return {
    take(points: number, why: string) {
      if (points <= 0) return;
      score -= points;
      reasons.push(`${why} (−${points})`);
    },
    note: (why: string) => reasons.push(why),
    done: (clean: string): Scored => ({
      score: Math.max(0, Math.round(score)),
      reasons: reasons.length ? reasons : [clean],
    }),
  };
}

function security(s: Sections): Scored {
  const r = ok<Security>(s, 'R');
  if (r) {
    const t = tally();
    const findings = Array.isArray(r.findings) ? r.findings : [];
    for (const sev of SEVERITIES) {
      const n =
        findings.filter((f) => f.severity === sev).length +
        (sev === 'critical' ? (r.withheldCritical ?? 0) : 0);
      t.take(n * config.severityPenalty[sev], plural(n, `${sev} issue`));
    }
    return t.done('No issues found by the passive checks');
  }
  const h = ok<SecurityHeaders>(s, 'H');
  return typeof h?.score === 'number'
    ? {
        score: h.score,
        reasons: [`Security headers only (grade ${h.grade}): no full security check`],
      }
    : null;
}

/** [field, good up to, poor past, penalty, how to say it]. */
const PERF: [keyof Performance, number, number, number, (v: number) => string][] = [
  ['loadMs', 2500, 6000, 40, (v) => `Load time ${(v / 1000).toFixed(1)} s`],
  ['bytes', 1_500_000, 4_000_000, 25, (v) => `Page weight ${(v / 1e6).toFixed(1)} MB`],
  ['requests', 60, 150, 20, (v) => `${v} requests`],
  [
    'thirdPartyShare',
    0.3,
    0.6,
    15,
    (v) => `${Math.round(v * 100)}% of requests go to third parties`,
  ],
];

function performance(s: Sections): Scored {
  const j = ok<Performance>(s, 'J');
  if (!j) return null;
  const psi = j.vitals?.score;
  if (typeof psi === 'number')
    return { score: psi, reasons: [`PageSpeed performance score ${psi}`] };
  const t = tally();
  for (const [key, good, poor, penalty, say] of PERF) {
    const v = j[key];
    if (typeof v === 'number' && v > good) t.take(v > poor ? penalty : penalty / 2, say(v));
  }
  return t.done('Fast, light page');
}

function seo(s: Sections): Scored {
  const i = ok<Seo>(s, 'I');
  if (!i) return null;
  const t = tally();
  const h1 = Array.isArray(i.h1) ? i.h1.length : 0;
  if (!i.title) t.take(20, 'No page title');
  if (!i.description) t.take(15, 'No meta description');
  if (h1 !== 1) t.take(h1 ? 5 : 15, h1 ? `${h1} H1 headings (one is best)` : 'No H1 heading');
  if (!i.canonical) t.take(10, 'No canonical link');
  if (/noindex/i.test(i.robotsMeta ?? ''))
    t.take(15, 'The page asks search engines not to index it');
  if (!i.robotsTxt) t.take(5, 'No robots.txt');
  if (!i.sitemap?.found) t.take(10, 'No sitemap.xml');
  if (!Object.keys(i.openGraph ?? {}).length) t.take(5, 'No Open Graph tags for link previews');
  if (!i.jsonLdTypes?.length) t.take(5, 'No structured data (JSON-LD)');
  return t.done('Every SEO basic is in place');
}

function privacy(s: Sections): Scored {
  const k = ok<Privacy>(s, 'K');
  if (!k) return null;
  const t = tally();
  const trackers = k.trackers?.length ?? 0;
  const cookies = k.trackingCookiesBeforeConsent?.length ?? 0;
  t.take(Math.min(30, 5 * trackers), plural(trackers, 'tracker'));
  t.take(Math.min(40, 10 * cookies), `${plural(cookies, 'tracking cookie')} set before consent`);
  if (trackers && !k.consentManager?.length) t.take(15, 'Trackers but no consent banner');
  return t.done('No trackers found');
}

/** "8.1.2" is older than "8.2"; a part that isn't a number stops the comparison (not older). */
export function olderThan(version: string, minimum: string): boolean {
  const v = version.split('.').map(Number);
  for (const [i, m] of minimum.split('.').map(Number).entries()) {
    const x = v[i] ?? 0;
    if (Number.isNaN(x)) return false;
    if (x !== m) return x < m;
  }
  return false;
}

function freshness(s: Sections): Scored {
  const a = s.A?.status === 'ok' && Array.isArray(s.A.data) ? (s.A.data as Detection[]) : null;
  if (!a) return null;
  const t = tally();
  const minimum: Record<string, string | undefined> = config.minimumVersion;
  const old = a.filter((d) => {
    const min = minimum[d.slug];
    return config.endOfLife.includes(d.slug) || (min && d.version && olderThan(d.version, min));
  });
  t.take(
    Math.min(40, 10 * old.length),
    `Outdated: ${old.map((d) => (d.version ? `${d.name} ${d.version}` : d.name)).join(', ')}`,
  );
  const r = ok<Security>(s, 'R');
  const vulns = (Array.isArray(r?.findings) ? r.findings : []).filter(
    (f) => f.check === 'vulnerable-library',
  );
  const library = (f: { title: string }) => f.title.split(':')[0];
  const vulnerable = new Set(vulns.map(library));
  // The stored grade is public but withholdCritical() hides critical findings, so name only libraries
  // a public viewer can also see in section R; the rest are counted.
  const named = [...new Set(vulns.filter((f) => f.severity !== 'critical').map(library))];
  const unnamed = vulnerable.size - named.length;
  if (unnamed)
    named.push(
      `${unnamed === 1 ? '1 library' : `${unnamed} libraries`} with a critical issue (details for verified owners)`,
    );
  t.take(Math.min(60, 15 * vulnerable.size), `Known vulnerabilities in ${named.join(', ')}`);
  if (r?.libraries?.status === 'unavailable')
    t.note('The vulnerable-library check was unavailable');
  const days = ok<{ daysLeft: number }>(s, 'G')?.daysLeft;
  if (typeof days === 'number' && days < 14)
    t.take(
      days < 0 ? 40 : 15,
      days < 0 ? 'Certificate expired' : `Certificate expires in ${days} days`,
    );
  return t.done('No outdated or vulnerable libraries found');
}

const SCORERS: Record<SubScoreId, (s: Sections) => Scored> = {
  security,
  performance,
  seo,
  privacy,
  freshness,
};

/** The overall grade for a report. Pure: the scanner stores it, web recomputes it for older reports. */
export function gradeReport(report: Report): Grade {
  const sections = report.sections ?? {};
  const subScores = (Object.keys(config.weights) as SubScoreId[]).map((id): SubScore => {
    const r = SCORERS[id](sections);
    return {
      id,
      label: LABELS[id],
      weight: config.weights[id],
      score: r?.score ?? null,
      reasons: r?.reasons ?? ['Not measured in this scan'],
    };
  });
  const used = subScores.filter((x) => x.score !== null);
  const total = used.reduce((n, x) => n + x.weight, 0);
  if (!total)
    return { letter: null, score: null, subScores, note: 'Not enough data to grade this site' };
  const score = Math.round(used.reduce((n, x) => n + x.weight * (x.score ?? 0), 0) / total);
  const missing = subScores.filter((x) => x.score === null).map((x) => x.label);
  return {
    letter: gradeFor(score),
    score,
    subScores,
    ...(missing.length && {
      note: `${missing.join(', ')} not measured, so the grade weighs the other sub-scores`,
    }),
  };
}
