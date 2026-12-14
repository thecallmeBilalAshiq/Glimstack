// Sections A (technologies, finished by detect() in worker.ts) and O (screenshot). PLAN §9, D-009.
import { getProbes, type Signals } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import type { Sitemap } from '@glimstack/engine/sections';
import { resolvePublic, safeFetch } from '@glimstack/url-safety';
import { type Browser, chromium } from 'playwright';
import type { Collected, Collector, Sections } from '../runner.ts';
import { runAxe } from './axe.ts';
import { collectPage } from './collect.ts';
import { robotsBlocks } from './robots.ts';
import { type StorageConfig, storageFromEnv, uploadScreenshot } from './screenshot.ts';

/** Names us and links to the page that explains the scanner (PLAN §9 "Be honest with sites"). */
export const USER_AGENT = `GlimstackBot/1.0 (+${process.env.SITE_URL ?? 'https://glimstack.vercel.app'}/bot)`;

/** A bot-protection page (Cloudflare and similar). We report it and never try to get past it. */
export function isBotChallenge(
  status: number | null,
  headers: Record<string, string>,
  title: string,
): boolean {
  if (headers['cf-mitigated'] === 'challenge') return true;
  return (
    (status === 403 || status === 429 || status === 503) &&
    /just a moment|attention required|checking your browser|access denied|are you a robot/i.test(
      title,
    )
  );
}

/** The sitemap named in robots.txt, else /sitemap.xml: whether it exists and how many URLs it lists. */
export async function fetchSitemap(url: string, robots: string): Promise<Sitemap | null> {
  const named = robots.match(/^\s*sitemap\s*:\s*(\S+)/im)?.[1];
  const target = named && /^https?:\/\//i.test(named) ? named : new URL('/sitemap.xml', url).href;
  try {
    const r = await safeFetch(target, {
      userAgent: USER_AGENT,
      maxBytes: 5 * 1024 * 1024,
      timeoutMs: 5_000,
    });
    const xml = new TextDecoder().decode(r.body);
    const found = r.status === 200 && /<(urlset|sitemapindex)\b/i.test(xml);
    return {
      url: target,
      found,
      urls: found ? (xml.match(/<loc>/gi)?.length ?? 0) : 0,
      index: /<sitemapindex\b/i.test(xml),
    };
  } catch {
    return null; // too big, too slow or unreachable: reported as unknown, not as missing
  }
}

let browser: Promise<Browser> | undefined;
/**
 * One Chromium process for the whole worker; each scan gets its own context (PLAN §9). A crashed or
 * failed launch is forgotten, so the next scan starts a new one. Playwright's own signal handlers
 * are off: they would kill Chromium on SIGTERM before main.ts lets running scans finish.
 */
export const getBrowser = () => {
  browser ??= chromium.launch({ handleSIGINT: false, handleSIGTERM: false }).then(
    (b) => {
      b.once('disconnected', () => {
        browser = undefined;
      });
      return b;
    },
    (error: unknown) => {
      browser = undefined;
      throw error;
    },
  );
  return browser;
};
export async function closeBrowser() {
  if (browser) await (await browser).close();
  browser = undefined;
}

export function pageCollector(storage: StorageConfig | null = storageFromEnv()): Collector {
  const probes = getProbes(defaultDb());
  return {
    sections: ['A', 'O'],
    timeoutMs: 35_000,
    run: async (url, signal): Promise<Collected> => {
      const { hostname } = new URL(url);
      await resolvePublic(hostname); // throws on a private address before the browser is involved

      let robots = '';
      try {
        const r = await safeFetch(new URL('/robots.txt', url).href, {
          userAgent: USER_AGENT,
          maxBytes: 512 * 1024,
          timeoutMs: 5_000,
        });
        if (r.status === 200) robots = new TextDecoder().decode(r.body);
      } catch {} // no robots.txt (or unreachable) means no rules
      if (robotsBlocks(robots, new URL(url).pathname)) {
        const reason = 'robots.txt disallows GlimstackBot';
        return { sections: { A: { status: 'blocked', reason }, O: { status: 'blocked', reason } } };
      }

      const context = await (await getBrowser()).newContext({
        userAgent: USER_AGENT,
        acceptDownloads: false,
        viewport: { width: 1280, height: 800 },
      });
      signal.addEventListener('abort', () => void context.close(), { once: true });
      try {
        signal.throwIfAborted(); // timed out before the context existed: the listener above never fires
        // Layer on top of the firewall (GS-23): requests to hosts that resolve privately are dropped.
        const verdicts = new Map<string, Promise<boolean>>();
        await context.route('**/*', async (route) => {
          const u = new URL(route.request().url());
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return route.continue();
          let ok = verdicts.get(u.hostname);
          if (!ok) {
            ok = resolvePublic(u.hostname).then(
              () => true,
              () => false,
            );
            verdicts.set(u.hostname, ok);
          }
          return (await ok) ? route.continue() : route.abort('blockedbyclient');
        });
        const page = await context.newPage();
        const { signals, status, title, timings } = await collectPage(page, url, probes);
        if (isBotChallenge(status, signals.headers ?? {}, title)) {
          const reason = 'blocked by the site (bot challenge)';
          return {
            sections: { A: { status: 'blocked', reason }, O: { status: 'blocked', reason } },
          };
        }
        // A failed or slow accessibility run only drops that part of section S.
        const a11y = await runAxe(page).catch(() => undefined);
        const sections: Sections = {};
        if (storage) {
          const jpeg = await page.screenshot({ type: 'jpeg', quality: 60 });
          sections.O = {
            status: 'ok',
            data: { path: await uploadScreenshot(storage, hostname, jpeg) },
          };
        } else
          sections.O = { status: 'unavailable', reason: 'screenshot storage is not configured' };
        const out: Partial<Signals> = { ...signals };
        if (robots) out.robots = robots;
        // Sections A and C, H–K are built by worker.ts once every collector's signals are in.
        return {
          sections,
          signals: out,
          facts: { timings, sitemap: await fetchSitemap(url, robots), ...(a11y ? { a11y } : {}) },
        };
      } finally {
        await context.close().catch(() => {});
      }
    },
  };
}
