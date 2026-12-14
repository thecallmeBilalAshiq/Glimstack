// Section R, the security check (PLAN §25, GS-29/GS-30). Runs after detect(): it needs the page's
// script URLs, sections E/G/H and the detected libraries. Every request is one a normal visitor's
// browser also makes (same-site JS, source maps, http:// of the home page) or goes to OSV.dev.
import { createHash } from 'node:crypto';
import {
  type Detection,
  type Finding,
  passiveFindings,
  type Section,
  type Security,
  type Signals,
  sameSite,
  sortFindings,
  sourceMapRefs,
} from '@glimstack/engine';
import type { SecurityHeaders } from '@glimstack/engine/sections';
import { safeFetch } from '@glimstack/url-safety';
import type { EmailSetup } from './collectors/email.ts';
import type { TlsSummary } from './collectors/tls.ts';
import { type Fetcher, vulnerableLibraries } from './osv.ts';
import { USER_AGENT } from './page/collector.ts';
import type { Sections } from './runner.ts';

const MAX_JS_FILES = 10;
const MAX_JS_BYTES = 2 * 1024 * 1024;
const MAX_MAPS = 3;
const MAP_PROBE_BYTES = 64 * 1024;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * `Contact:` values from a security.txt (RFC 9116), shown next to withheld critical issues (GS-31).
 * Only mailto and http(s): `tel:` is a phone number, which we never store. At most 3, 256 chars each.
 */
/** Role mailboxes only (CLAUDE.md: no data about people, as D-062 does for section N); any domain. */
const ROLE_MAILTO =
  /^mailto:(security|abuse|psirt|cert|csirt|soc|infosec|secops|vuln[a-z-]*|disclosure|responsible-?disclosure|bug-?bounty|bugs|hackerone|contact|info|support|help|webmaster)(\+[^@]*)?@/i;

export const securityContacts = (txt: string) =>
  [
    ...new Set(
      [...txt.matchAll(/^contact:[ \t]*(\S+)[ \t]*$/gim)]
        .map((m) => m[1] ?? '')
        .filter((c) => c.length <= 256 && (/^https?:\/\//i.test(c) || ROLE_MAILTO.test(c))),
    ),
  ].slice(0, 3);
const okData = <T>(s: Section | undefined) => (s?.status === 'ok' ? (s.data as T) : null);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

export type SecurityCheck = (
  url: string,
  signals: Partial<Signals>,
  sections: Sections,
) => Promise<Section>;

export function securityCheck(fetcher: Fetcher = safeFetch): SecurityCheck {
  const get = (url: string, maxBytes: number) =>
    fetcher(url, { userAgent: USER_AGENT, maxBytes, timeoutMs: 5_000 });

  /** A referenced map counts as public when it answers 200 with JSON, or is bigger than the probe. */
  // shortcut: a 404 page over 64 KB also reads as "public"; check the status once safeFetch can stop early.
  const isPublicMap = (u: string) =>
    get(u, MAP_PROBE_BYTES).then(
      (r) => r.status === 200 && text(r.body).trimStart().startsWith('{'),
      (e: { code?: string }) => e.code === 'too_large',
    );

  return async (url, signals, sections) => {
    const a = sections.A;
    if (!a) return { status: 'unavailable', reason: 'the page was not loaded' };
    if (a.status !== 'ok') return a;

    const page = signals.url ?? url; // after redirects, e.g. https://www.example.com/
    const jsUrls = [...new Set(signals.scriptSrc ?? [])]
      .filter((u) => sameSite(u, page))
      .slice(0, MAX_JS_FILES);
    const [files, httpsRedirect, libraries, contacts] = await Promise.all([
      Promise.all(
        jsUrls.map((u) =>
          get(u, MAX_JS_BYTES).then(
            (r) => (r.status === 200 ? [{ where: u, text: text(r.body) }] : []),
            () => [], // shortcut: files over 2 MB (or unreachable) are skipped, not scanned in part
          ),
        ),
      ).then((f) => f.flat()),
      // Fetch the http:// home page; null when port 80 is closed or the answer is unusable.
      get(`http://${new URL(url).host}/`, 5 * 1024 * 1024).then(
        (r) => r.url.startsWith('https:'),
        () => null,
      ),
      vulnerableLibraries(a.data as Detection[], fetcher).then(
        (v) => ({ status: 'ok' as const, ...v }),
        (e: Error) => ({ status: 'unavailable' as const, reason: `OSV.dev: ${e.message}` }),
      ),
      // The disclosure contact the site publishes for exactly this (RFC 9116).
      get(new URL('/.well-known/security.txt', page).href, 32 * 1024).then(
        (r) => (r.status === 200 ? securityContacts(text(r.body)) : []),
        () => [],
      ),
    ]);

    const maps = [
      ...new Set(
        files.flatMap((f) =>
          sourceMapRefs(f.text).flatMap((ref) => URL.parse(ref, f.where)?.href ?? []),
        ),
      ),
    ]
      .filter((u) => /^https?:/.test(u))
      .slice(0, MAX_MAPS);
    const isPublic = await Promise.all(maps.map(isPublicMap));
    const publicMaps = maps.filter((_, i) => isPublic[i]);

    const email = okData<EmailSetup>(sections.E);
    // Unanswered DNS questions are unknown, not missing: never claim "no SPF/DMARC" from them (GS-36).
    const emailForChecks = email && {
      ...email,
      spf: email.unknown?.includes('SPF') ? 'unknown' : email.spf,
      dmarc: email.unknown?.includes('DMARC') ? { policy: null } : email.dmarc,
    };
    const findings: Finding[] = passiveFindings({
      url: page,
      headers: signals.headers ?? {},
      html: signals.html ?? '',
      sources: [
        ...(signals.scripts ?? []).map((t) => ({ where: 'inline script', text: t })),
        ...files,
      ],
      hash: sha256,
      securityHeaders: okData<SecurityHeaders>(sections.H),
      email: emailForChecks,
      certDaysLeft: okData<TlsSummary>(sections.G)?.daysLeft ?? null,
      httpsRedirect,
      publicSourceMaps: publicMaps,
    });
    const data: Security = {
      findings: sortFindings([
        ...findings,
        ...(libraries.status === 'ok' ? libraries.findings : []),
      ]),
      libraries:
        libraries.status === 'ok'
          ? { status: 'ok', checked: libraries.checked }
          : { status: 'unavailable', reason: libraries.reason },
      ...(contacts.length > 0 && { contacts }),
    };
    return { status: 'ok', data };
  };
}
