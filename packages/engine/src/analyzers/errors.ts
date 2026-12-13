// Common errors (PLAN §26, GS-32): what's broken on the page, each with a plain-English fix tip.
// The scanner collects; this classifies. Tips and framework console patterns live in fix-tips.json,
// keyed by error type and then by framework slug (most specific first), so no AI is involved.
import type { PageTimings } from '../sections/performance.ts';
import type { Seo } from '../sections/seo.ts';
import type { Detection, FailedRequest, Signals } from '../types.ts';
import data from './fix-tips.json' with { type: 'json' };

export type ErrorType = keyof typeof data.tips;
export type CommonError = {
  type: ErrorType;
  title: string;
  count: number;
  items: string[];
  tip: string;
};
/** One axe-core rule violation: the rule id, its help text and how many elements fail it. */
export type A11yViolation = { id: string; help: string; nodes: number };

export type ErrorInput = {
  signals: Partial<Signals>;
  detections: readonly Detection[];
  timings?: PageTimings | null;
  seo?: Seo | null;
  /** Links that returned 404/410/5xx or whose host doesn't exist, out of `linksChecked`. */
  brokenLinks?: FailedRequest[];
  linksChecked?: number;
  a11y?: A11yViolation[];
};

const MAX_ITEMS = 10;
/** Beyond these, a page feels slow on a phone; they match the "poor" end of common budgets. */
const SLOW_MS = 5_000;
const HEAVY_BYTES = 5 * 1024 * 1024;

const WARNINGS = data.frameworkWarnings.map((w) => ({ ...w, re: new RegExp(w.pattern, 'i') }));
const MIXED = /mixed content/i;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function tipFor(type: ErrorType, keys: readonly string[]): string {
  const tips: Record<string, string> = data.tips[type];
  return tips[Object.keys(tips).find((k) => keys.includes(k)) ?? 'default'] ?? '';
}

/** robots.txt has `Disallow: /` (and no `Allow: /`) in a group that applies to `*`. */
export function robotsBlocksAll(robots: string): boolean {
  let agents: string[] = [];
  let inRules = false;
  let blocked = false;
  let allowed = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [key = '', ...rest] = raw.replace(/#.*/, '').split(':');
    const k = key.trim().toLowerCase();
    const v = rest.join(':').trim();
    if (k === 'user-agent') {
      if (inRules) agents = [];
      inRules = false;
      agents.push(v);
    } else if (k === 'disallow' || k === 'allow') {
      inRules = true;
      if (agents.includes('*') && v === '/') {
        if (k === 'disallow') blocked = true;
        else allowed = true;
      }
    }
  }
  return blocked && !allowed;
}

const req = (r: FailedRequest) => `${r.status ?? r.error ?? 'failed'} ${r.url}`;

export function findErrors(input: ErrorInput): CommonError[] {
  const { signals, timings, seo } = input;
  const slugs = input.detections.map((d) => d.slug);
  const out: CommonError[] = [];
  const add = (
    type: ErrorType,
    title: string,
    items: string[],
    keys = slugs,
    count = items.length || 1,
  ) => out.push({ type, title, count, items: items.slice(0, MAX_ITEMS), tip: tipFor(type, keys) });

  const consoleErrors = [...new Set(signals.consoleErrors ?? [])];
  const mixed = consoleErrors.filter((m) => MIXED.test(m));
  const byFramework = new Map<string, { name: string; items: string[] }>();
  const jsErrors: string[] = [];
  for (const m of consoleErrors) {
    if (MIXED.test(m)) continue;
    const w = WARNINGS.find((x) => x.re.test(m));
    if (!w) jsErrors.push(m);
    else
      byFramework.set(w.framework, {
        name: w.name,
        items: [...(byFramework.get(w.framework)?.items ?? []), m],
      });
  }
  if (jsErrors.length)
    add('js-error', `${plural(jsErrors.length, 'JavaScript error')} on load`, jsErrors);
  for (const [framework, w] of byFramework)
    add('framework-warning', `${plural(w.items.length, `${w.name} warning`)}`, w.items, [
      framework,
    ]);

  // Chrome reports blocked or auto-upgraded http files on an https page as "Mixed Content" messages.
  if (mixed.length)
    add('mixed-content', `${plural(mixed.length, 'file')} loaded over insecure http`, mixed);
  const failed = signals.failedRequests ?? [];
  if (failed.length)
    add('failed-request', `${plural(failed.length, 'file')} failed to load`, failed.map(req));

  const broken = input.brokenLinks ?? [];
  if (broken.length)
    add(
      'broken-link',
      `${plural(broken.length, 'broken link')}${input.linksChecked ? ` (of ${input.linksChecked} checked)` : ''}`,
      broken.map(req),
    );

  for (const v of input.a11y ?? [])
    add('accessibility', `${v.help} (${plural(v.nodes, 'element')})`, [], [v.id], v.nodes);

  if (timings) {
    const slow: string[] = [];
    if (timings.loadMs !== null && timings.loadMs > SLOW_MS)
      slow.push(`Loads in ${(timings.loadMs / 1000).toFixed(1)} s`);
    if (timings.bytes > HEAVY_BYTES)
      slow.push(`Weighs ${(timings.bytes / 1024 / 1024).toFixed(1)} MB`);
    if (slow.length) add('slow-page', 'Slow or heavy page', slow);
    if ((timings.redirects ?? 0) >= 2)
      add(
        'redirect-chain',
        `${plural(timings.redirects ?? 0, 'redirect')} before the page loads`,
        [],
        slugs,
        timings.redirects,
      );
  }

  if (signals.robots && robotsBlocksAll(signals.robots))
    add('seo-blocked', 'robots.txt blocks every search engine', []);
  if (seo) {
    if (seo.sitemap && !seo.sitemap.found)
      add('seo-no-sitemap', 'No sitemap found', [seo.sitemap.url]);
    if (!seo.title) add('seo-no-title', 'The page has no title', []);
  }
  return out;
}
