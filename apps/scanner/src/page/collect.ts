/// <reference lib="dom" />
// Loads one page in Playwright and returns the engine's Signals for it (PLAN §6). Used by the scanner's
// page collector (behind url-safety, see collector.ts) and by `pnpm fixture:record` (GS-07).
import type { FailedRequest, Probes, Signals } from '@glimstack/engine';
import type { PageTimings } from '@glimstack/engine/sections';
import type { Page } from 'playwright';

const MAX_ELEMENTS = 10;
const MAX_VALUE = 500;
const MAX_ERRORS = 50;
const MAX_LINKS = 500;

/**
 * Navigates `page` to `url`, waits for the network to settle, and reads every signal the probes ask
 * for. `status` is the main response's HTTP status (null if there was no response).
 */
export async function collectPage(
  page: Page,
  url: string,
  probes: Probes,
): Promise<{ signals: Signals; status: number | null; title: string; timings: PageTimings }> {
  const hosts = new Set<string>();
  page.on('request', (r) => {
    try {
      hosts.add(new URL(r.url()).hostname);
    } catch {}
  });
  // Common errors (PLAN §26). Capped: a page can log thousands.
  const consoleErrors: string[] = [];
  const failedRequests: FailedRequest[] = [];
  const logError = (m: string) =>
    consoleErrors.length < MAX_ERRORS && consoleErrors.push(m.slice(0, MAX_VALUE));
  const logFailed = (f: FailedRequest) =>
    failedRequests.length < MAX_ERRORS &&
    failedRequests.push({ ...f, url: f.url.slice(0, MAX_VALUE) });
  page.on('pageerror', (e) => logError(e.message));
  page.on('console', (m) => {
    const text = m.text();
    // "Failed to load resource" repeats a failed request, which is listed on its own.
    if (m.type() === 'error' && !text.startsWith('Failed to load resource')) {
      const at = m.location().url;
      logError(at ? `${text} (${at}:${m.location().lineNumber + 1})` : text);
    } else if (m.type() === 'warning' && /mixed content/i.test(text)) logError(text);
  });
  page.on('response', (r) => {
    if (r.status() >= 400)
      logFailed({ url: r.url(), status: r.status(), type: r.request().resourceType() });
  });
  page.on('requestfailed', (r) => {
    const error = r.failure()?.errorText ?? 'failed';
    // ABORTED: cancelled by the page or navigation; BLOCKED_BY_CLIENT: our own private-host guard.
    if (!/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(error))
      logFailed({ url: r.url(), error, type: r.resourceType() });
  });
  const response = await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries((await response?.allHeaders()) ?? {}))
    headers[k.toLowerCase()] = v;

  // Fixtures are committed, so keep cookie names only. shortcut: values dropped, so cookie-value
  // version patterns never fire in golden tests; fine until a fixture needs one.
  const cookies: Record<string, string> = {};
  for (const c of await page.context().cookies()) cookies[c.name] = '';

  const inPage = await page.evaluate(
    ({ probes, maxEl, maxVal, maxLinks }) => {
      const cap = (s: string) => s.slice(0, maxVal);
      // String() throws on objects without a usable toString (null prototype, odd Symbol.toPrimitive).
      const str = (x: unknown) => {
        try {
          return cap(String(x));
        } catch {
          return Object.prototype.toString.call(x);
        }
      };
      const meta: Record<string, string[]> = {};
      for (const m of document.querySelectorAll('meta')) {
        const key = (m.getAttribute('name') ?? m.getAttribute('property'))?.toLowerCase();
        const content = m.getAttribute('content');
        if (key && content !== null) meta[key] = [...(meta[key] ?? []), content];
      }
      const js: Record<string, string> = {};
      for (const path of probes.jsPaths) {
        let v: unknown = window;
        for (const part of path.split('.')) {
          try {
            v = v == null ? undefined : (v as Record<string, unknown>)[part];
          } catch {
            v = undefined;
          }
        }
        if (v !== undefined && v !== null) js[path] = str(v);
      }
      const dom: Record<
        string,
        {
          text?: string[];
          attributes?: Record<string, string[]>;
          properties?: Record<string, string[]>;
        }
      > = {};
      for (const selector of probes.domSelectors) {
        let els: Element[];
        try {
          els = [...document.querySelectorAll(selector)].slice(0, maxEl);
        } catch {
          continue; // upstream selector the browser can't parse
        }
        if (els.length === 0) continue;
        const spec = probes.dom[selector];
        const hit: (typeof dom)[string] = {};
        if (spec?.text) hit.text = els.map((e) => cap(e.textContent ?? ''));
        if (spec?.attributes) {
          hit.attributes = {};
          for (const a of spec.attributes) {
            const vals = els.map((e) => e.getAttribute(a)).filter((x): x is string => x !== null);
            if (vals.length > 0) hit.attributes[a] = vals.map(cap);
          }
        }
        if (spec?.properties) {
          hit.properties = {};
          for (const p of spec.properties) {
            const vals = els
              .map((e) => (e as unknown as Record<string, unknown>)[p])
              .filter((x) => x !== undefined && x !== null);
            if (vals.length > 0) hit.properties[p] = vals.map(str);
          }
        }
        dom[selector] = hit;
      }
      const scripts = [...document.scripts];
      return {
        html: document.documentElement.outerHTML,
        // biome-ignore lint/performance/useDomNodeTextContent: Signals.text is the visible text, which only innerText gives
        text: document.body?.innerText ?? '',
        css: [...document.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n'),
        scripts: scripts.filter((s) => !s.src).map((s) => s.textContent ?? ''),
        scriptSrc: scripts.filter((s) => s.src).map((s) => s.src),
        meta,
        js,
        dom,
        links: [
          ...new Set(
            [...document.querySelectorAll('a[href]')].map((a) => (a as HTMLAnchorElement).href),
          ),
        ]
          .slice(0, maxLinks)
          .map(cap),
      };
    },
    { probes, maxEl: MAX_ELEMENTS, maxVal: MAX_VALUE, maxLinks: MAX_LINKS },
  );

  const perf = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      loadMs: nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd - nav.startTime) : null,
      bytes: (nav?.transferSize ?? 0) + res.reduce((n, r) => n + r.transferSize, 0),
      urls: res.map((r) => r.name),
    };
  });
  // shortcut: "own site" = the page host minus www. and its subdomains; static.example-cdn.com
  // counts as third party. Upgrade with a public-suffix list.
  const site = new URL(page.url()).hostname.replace(/^www\./, '');
  const third = perf.urls.filter((u) => {
    try {
      const h = new URL(u).hostname;
      return h !== site && !h.endsWith(`.${site}`);
    } catch {
      return false;
    }
  }).length;
  let redirects = 0;
  for (let r = response?.request().redirectedFrom(); r; r = r.redirectedFrom()) redirects++;
  return {
    timings: {
      loadMs: perf.loadMs,
      bytes: perf.bytes,
      requests: perf.urls.length + 1,
      thirdPartyRequests: third,
      redirects,
    },
    signals: {
      url: page.url(),
      headers,
      cookies,
      xhr: [...hosts].sort(),
      ...inPage,
      consoleErrors,
      failedRequests,
    },
    status: response?.status() ?? null,
    title: await page.title().catch(() => ''),
  };
}
