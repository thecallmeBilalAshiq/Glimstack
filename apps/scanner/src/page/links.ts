// Broken links (PLAN §26): up to 50 links from the page, checked slowly (2 at a time) through the
// SSRF guard, HEAD first and GET when a server doesn't do HEAD.
import type { FailedRequest } from '@glimstack/engine';
import { SafeFetchError, type SafeFetchOptions, safeFetch } from '@glimstack/url-safety';
import { USER_AGENT } from './collector.ts';

export type LinkReport = { checked: number; broken: FailedRequest[] };

const MAX_LINKS = 50;
const CONCURRENCY = 2;

/** One link: its status, or the reason it couldn't be reached. Throws for links we won't check. */
async function status(url: string, opts: SafeFetchOptions): Promise<number> {
  const get = (method: 'HEAD' | 'GET') =>
    safeFetch(url, {
      userAgent: USER_AGENT,
      timeoutMs: 5_000,
      maxBytes: 256 * 1024,
      ...opts,
      method,
    });
  try {
    const head = await get('HEAD');
    // Some servers refuse or mishandle HEAD; ask again the way a browser would.
    return head.status === 405 || head.status === 501 || head.status === 403 || head.status === 404
      ? (await get('GET')).status
      : head.status;
  } catch (error) {
    if (error instanceof SafeFetchError && error.code === 'too_large') return 200; // it answered with content
    throw error;
  }
}

/**
 * Broken = 404, 410 or 5xx, or a host that doesn't exist. Timeouts, bot walls (401/403/429) and links
 * the SSRF guard refuses are not reported: we can't tell whether a visitor would see them work.
 */
export async function checkLinks(
  pageUrl: string,
  links: readonly string[],
  opts: SafeFetchOptions & { deadlineMs?: number } = {},
): Promise<LinkReport> {
  const { deadlineMs = 12_000, ...fetchOpts } = opts;
  const page = pageUrl.replace(/#.*/, '');
  const targets = [
    ...new Set(links.filter((l) => /^https?:\/\//i.test(l)).map((l) => l.replace(/#.*/, ''))),
  ]
    .filter((l) => l !== page)
    .slice(0, MAX_LINKS);
  const end = Date.now() + deadlineMs;
  const broken: FailedRequest[] = [];
  let next = 0;
  let checked = 0;
  const worker = async () => {
    while (next < targets.length && Date.now() < end) {
      const url = targets[next++] as string;
      try {
        const s = await status(url, fetchOpts);
        if (s === 404 || s === 410 || s >= 500) broken.push({ url, status: s });
      } catch (error) {
        if (error instanceof SafeFetchError && error.code === 'dns_failed')
          broken.push({ url, error: 'host not found' });
      }
      checked++;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { checked, broken: broken.sort((a, b) => a.url.localeCompare(b.url)) };
}
