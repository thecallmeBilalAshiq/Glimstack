// The case-file view of a report (PLAN §23, GS-33): grade, case number, stack anatomy and the verdict
// per section. Pure helpers shared by the report, compare page and share card.
import {
  type Detection,
  type Grade,
  gradeReport,
  type Report,
  type SectionId,
} from '@glimstack/engine';

/** The stored grade, or one computed now for reports scanned before GS-33. */
export const gradeOf = (report: Report): Grade => report.grade ?? gradeReport(report);

/** "Case #000123": a domain keeps one case number, its row id, across rescans. */
export const caseLabel = (n: number) => `Case #${String(n).padStart(6, '0')}`;

const okData = (report: Report, id: SectionId) => {
  const s = report.sections?.[id];
  return s?.status === 'ok' ? s.data : undefined;
};
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const field = (v: unknown, key: string) =>
  v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined;

/** Layers of the stack anatomy diagram, bottom up, with the engine categories that fill each. */
const LAYERS: [string, string[]][] = [
  ['Hosting', ['PaaS', 'IaaS', 'Hosting']],
  ['CDN', ['CDN']],
  ['Server', ['Web servers', 'Reverse proxies', 'Load balancers', 'Programming languages']],
  ['Framework', ['Web frameworks', 'CMS', 'Ecommerce', 'Static site generator', 'Page builders']],
  ['Frontend', ['JavaScript frameworks', 'UI frameworks', 'JavaScript libraries']],
  [
    'Analytics & marketing',
    ['Analytics', 'Tag managers', 'Advertising', 'Marketing automation', 'Retargeting'],
  ],
  ['Payments', ['Payment processors', 'Buy now pay later']],
];

export type Layer = { layer: string; items: string[] };

/** When a technology fits several layers, the most telling wins: Next.js is a framework, not a server. */
const PRIORITY = [
  'Framework',
  'Payments',
  'Analytics & marketing',
  'CDN',
  'Hosting',
  'Frontend',
  'Server',
];

/** Each technology sits in one layer (PRIORITY decides); hosting adds B's network owners, CDN adds C. */
export function anatomy(report: Report): Layer[] {
  const a = okData(report, 'A');
  const detections = (Array.isArray(a) ? a : []) as Detection[];
  const addresses = field(okData(report, 'B'), 'addresses');
  const items: Record<string, Set<string>> = Object.fromEntries(
    LAYERS.map(([l]) => [l, new Set()]),
  );
  for (const h of Array.isArray(addresses)
    ? strings(addresses.map((x) => field(x, 'provider')))
    : [])
    items.Hosting?.add(h);
  for (const c of strings(field(okData(report, 'C'), 'cdn'))) items.CDN?.add(c);
  for (const d of detections) {
    const fits = (layer: string) =>
      LAYERS.find(([l]) => l === layer)?.[1].some((c) => d.categories?.includes(c));
    const layer = PRIORITY.find(fits);
    if (layer) items[layer]?.add(d.name);
  }
  return LAYERS.map(([layer]) => ({ layer, items: [...(items[layer] ?? [])] }));
}

export type Tone = 'good' | 'warn' | 'bad';
export type Verdict = { tone: Tone; text: string };
const toneOf = (score: number): Tone => (score >= 75 ? 'good' : score >= 45 ? 'warn' : 'bad');

/** Sections that feed a sub-score take their verdict from it. */
const FROM_SUBSCORE: Partial<Record<SectionId, Grade['subScores'][number]['id']>> = {
  A: 'freshness',
  I: 'seo',
  J: 'performance',
  K: 'privacy',
  R: 'security',
};

/**
 * The verdict card closing a section, or null for sections that only describe (B, D, F, L, M, N, O)
 * and for ones that didn't run (their body already says why).
 */
export function verdict(id: SectionId, report: Report, grade: Grade): Verdict | null {
  const data = okData(report, id);
  if (data === undefined) return null;
  const sub = grade.subScores.find((s) => s.id === FROM_SUBSCORE[id]);
  if (sub?.score != null)
    return { tone: toneOf(sub.score), text: `${sub.label} ${sub.score}/100. ${sub.reasons[0]}` };
  switch (id) {
    case 'C': {
      const cdn = strings(field(data, 'cdn'));
      return cdn.length
        ? { tone: 'good', text: `Served through ${cdn.join(', ')}` }
        : { tone: 'warn', text: 'No CDN found: visitors far away wait longer' };
    }
    case 'E': {
      const policy = field(field(data, 'dmarc'), 'policy');
      const unknown = field(data, 'unknown'); // DNS didn't answer (GS-36): no verdict on a guess
      if (Array.isArray(unknown) && unknown.includes('DMARC')) return null;
      return policy === 'reject' || policy === 'quarantine'
        ? { tone: 'good', text: `DMARC p=${policy}: spoofed email gets stopped` }
        : { tone: 'warn', text: 'Email from this domain can be spoofed' };
    }
    case 'G': {
      const days = field(data, 'daysLeft');
      if (typeof days !== 'number') return null;
      if (days < 0) return { tone: 'bad', text: 'The certificate has expired' };
      if (field(data, 'valid') === false)
        return { tone: 'bad', text: 'Browsers do not trust this certificate' };
      return days < 14
        ? { tone: 'warn', text: `The certificate expires in ${days} days` }
        : { tone: 'good', text: `Valid certificate, ${days} days left` };
    }
    case 'H': {
      const g = field(data, 'grade');
      if (typeof g !== 'string') return null;
      const tone = /^[AB]$/.test(g) ? 'good' : /^[CD]$/.test(g) ? 'warn' : 'bad';
      return { tone, text: `Security headers grade ${g}` };
    }
    case 'S': {
      const n = Array.isArray(field(data, 'errors'))
        ? (field(data, 'errors') as unknown[]).length
        : 0;
      return n
        ? { tone: 'warn', text: `${n} kind${n === 1 ? '' : 's'} of error found, each with a fix` }
        : { tone: 'good', text: 'No common errors found' };
    }
    default:
      return null;
  }
}
