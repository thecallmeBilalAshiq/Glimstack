// Security check, report section R (PLAN §25, GS-29). Passive only: every finding comes from what a
// normal visitor's browser already received. Pure like the rest of the engine: the scanner fetches the
// same-site JS files and passes in the hash function, so raw secrets never leave findSecrets().
import type { Report } from '../report.ts';
import type { SecurityHeaders } from '../sections/security-headers.ts';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export const SEVERITIES: readonly Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

export type Finding = {
  /** Which §25 check found it, e.g. `secret`, `cookie`, `vulnerable-library`. */
  check: string;
  severity: Severity;
  title: string;
  /** Page-derived (file URLs, cookie names, header values): render as text only. */
  details?: string[];
  /** Secrets only: e.g. `sk_live_••••1a2b`, plus SHA-256 of the raw value. The raw value is never kept. */
  masked?: string;
  hash?: string;
};

export type Security = {
  /** Most severe first. */
  findings: Finding[];
  /** Vulnerable-library lookup (OSV.dev, GS-30). An outage marks only this part unavailable. */
  libraries: { status: 'ok'; checked: number } | { status: 'unavailable'; reason: string };
  /** Set by withholdCritical(): critical findings hidden from this viewer. */
  withheldCritical?: number;
  /** `Contact:` values from the site's security.txt (mailto/http(s) only): who to tell. Page-derived. */
  contacts?: string[];
};

/**
 * Who sees critical details (H-10 #6, D-014). `owners` = public pages show only a count; the
 * DNS-verified owner (GS-31, apps/web/lib/owner.ts) sees them. Flip to `everyone` to show them publicly.
 */
export const CRITICAL_DETAILS: 'owners' | 'everyone' = 'owners';

const bySeverity = (a: Finding, b: Finding) =>
  SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity);
export const sortFindings = (f: Finding[]) => [...f].sort(bySeverity);

/** The report as a viewer without owner rights may see it: critical findings become a count. */
export function withholdCritical(report: Report, show = CRITICAL_DETAILS === 'everyone'): Report {
  const r = report.sections?.R; // stored JSON may predate or lack sections
  if (show || r?.status !== 'ok') return report;
  const data = r.data as Security;
  const hidden = data.findings.filter((f) => f.severity === 'critical').length;
  if (hidden === 0) return report;
  const findings = data.findings.filter((f) => f.severity !== 'critical');
  return {
    ...report,
    sections: {
      ...report.sections,
      R: { status: 'ok', data: { ...data, findings, withheldCritical: hidden } },
    },
  };
}

// ---------------------------------------------------------------- Secrets

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** base64url → latin-1 text. `atob` is a browser/Node API, which the engine doesn't use. */
function b64url(s: string): string {
  let acc = 0;
  let bits = 0;
  let out = '';
  for (const c of s) {
    const v = B64.indexOf(c === '+' ? '-' : c === '/' ? '_' : c);
    if (v < 0) break;
    acc = ((acc << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((acc >> bits) & 0xff);
    }
  }
  return out;
}

/** Keeps the known prefix and the last 4 characters: `sk_live_••••1a2b`. */
export const mask = (raw: string, keep: number) =>
  `${raw.slice(0, keep)}••••${raw.length >= keep + 12 ? raw.slice(-4) : ''}`;

type SecretPattern = {
  re: RegExp;
  /** null = not a secret after all (e.g. an ordinary JWT). */
  classify: (raw: string) => { title: string; severity: Severity; masked: string } | null;
};
const fixed =
  (title: string, severity: Severity, keep: number) =>
  (raw: string): { title: string; severity: Severity; masked: string } => ({
    title,
    severity,
    masked: mask(raw, keep),
  });
const PUBLIC = '(public by design: fine if your database rules are on)';

// Token shapes from scripts/lib/mask-secrets.ts, split into secret (Critical) and public-by-design (Info).
const PATTERNS: SecretPattern[] = [
  { re: /\b[rs]k_live_[0-9A-Za-z]{10,}/g, classify: fixed('Stripe secret key', 'critical', 8) },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, classify: fixed('AWS access key', 'critical', 4) },
  { re: /\bgh[pousr]_[0-9A-Za-z]{30,}/g, classify: fixed('GitHub token', 'critical', 4) },
  { re: /\bxox[abposr]-[0-9A-Za-z-]{10,}/g, classify: fixed('Slack token', 'critical', 5) },
  {
    re: /\bSG\.[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}/g,
    classify: fixed('SendGrid API key', 'critical', 3),
  },
  {
    // Up to the END line, also when the newlines are escaped inside a JS string.
    re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\s\S]{0,8000}?-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/g,
    classify: (raw) => ({
      title: 'Private key',
      severity: 'critical',
      masked: `${raw.slice(0, raw.indexOf('-----', 5) + 5)}••••`,
    }),
  },
  {
    re: /\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}/g,
    classify: (raw) => {
      const role = /"role"\s*:\s*"([^"]*)"/.exec(b64url(raw.split('.')[1] ?? ''))?.[1];
      if (role === 'service_role')
        return { title: 'Supabase service_role key', severity: 'critical', masked: mask(raw, 3) };
      if (role === 'anon')
        return { title: `Supabase anon key ${PUBLIC}`, severity: 'info', masked: mask(raw, 3) };
      return null; // other JWTs are usually a visitor's own session
    },
  },
  {
    re: /\bpk_(?:live|test)_[0-9A-Za-z]{10,}/g,
    classify: fixed('Stripe publishable key (public by design)', 'info', 8),
  },
  {
    re: /\bAIza[0-9A-Za-z_-]{35}/g,
    classify: fixed(`Google / Firebase API key ${PUBLIC}`, 'info', 4),
  },
];

/** Max characters scanned per source; same-site bundles are capped by the scanner too. */
const MAX_SOURCE = 5_000_000;

/**
 * Secret-shaped tokens in inline scripts and same-site JS files. `where` is `inline script` or the
 * file URL. Each distinct secret is one finding listing every place it was seen.
 */
export function findSecrets(
  sources: { where: string; text: string }[],
  hash: (raw: string) => string,
): Finding[] {
  const found = new Map<string, Finding & { details: string[] }>();
  for (const { where, text } of sources) {
    const body = text.slice(0, MAX_SOURCE);
    for (const p of PATTERNS) {
      for (const [raw] of body.matchAll(p.re)) {
        const c = p.classify(raw);
        if (!c) continue;
        const h = hash(raw);
        const f = found.get(h) ?? { check: 'secret', ...c, hash: h, details: [] };
        if (!f.details.includes(where)) f.details.push(where);
        found.set(h, f);
      }
    }
  }
  return [...found.values()];
}

/** `//# sourceMappingURL=` targets in a JS file (not inline `data:` maps). */
export const sourceMapRefs = (js: string): string[] =>
  [...js.slice(-MAX_SOURCE).matchAll(/[#@]\s*sourceMappingURL=([^\s'"*]+)/g)]
    .map((m) => m[1] as string)
    .filter((u) => !u.startsWith('data:'));

// ---------------------------------------------------------------- Page checks

/** Host of an absolute http(s) URL. `URL` isn't in the engine's lib, so it's parsed by hand. */
export const hostOf = (url: string) =>
  /^https?:\/\/([^/?#:]+)/i.exec(url)?.[1]?.toLowerCase() ?? null;

// shortcut: "same site" = the page host minus www. and its subdomains (same as the scanner's timings);
// upgrade with a public-suffix list.
export function sameSite(url: string, pageUrl: string): boolean {
  const h = hostOf(url);
  const site = hostOf(pageUrl)?.replace(/^www\./, '');
  return !!h && !!site && (h === site || h.endsWith(`.${site}`));
}

const MAX_HTML = 2_000_000;
// Tag regexes use [^<>], not [^>]: on `<img<img<img…` with no `>`, [^>]* rescans to the end from every start (quadratic).
const MAX_LISTED = 10;
const attr = (tag: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
    .exec(tag)
    ?.slice(1)
    .find((v) => v !== undefined)
    ?.replaceAll('&amp;', '&'); // serialized DOM escapes & in attributes

/** http:// files an https page loads. Links (<a>, canonical) aren't loaded, so they don't count. */
export function mixedContent(pageUrl: string, html: string): string[] {
  if (!pageUrl.startsWith('https:')) return [];
  const out = new Set<string>();
  for (const [tag, name] of html
    .slice(0, MAX_HTML)
    .matchAll(/<(script|img|iframe|audio|video|source|embed|link)\b[^<>]*>/gi)) {
    if (name?.toLowerCase() === 'link' && !/stylesheet|icon|preload/i.test(attr(tag, 'rel') ?? ''))
      continue;
    const src = attr(tag, 'src') ?? attr(tag, 'href');
    if (src?.toLowerCase().startsWith('http://')) out.add(src);
  }
  return [...out];
}

/** Third-party <script src> tags without an `integrity` attribute (SRI). */
export function scriptsWithoutSri(pageUrl: string, html: string): string[] {
  const out = new Set<string>();
  for (const [tag] of html.slice(0, MAX_HTML).matchAll(/<script\b[^<>]*>/gi)) {
    const src = attr(tag, 'src');
    // A protocol-relative `//cdn…` src is third-party too; give it a scheme so hostOf can read it.
    const abs = src?.startsWith('//') ? `https:${src}` : src;
    if (src && abs && hostOf(abs) && !sameSite(abs, pageUrl) && !attr(tag, 'integrity'))
      out.add(src);
  }
  return [...out];
}

/** Cookie names from the main document's Set-Cookie lines (joined by `\n`), with the flags they lack. */
export function weakCookies(
  setCookie: string | undefined,
  https: boolean,
): { name: string; missing: string[] }[] {
  const out: { name: string; missing: string[] }[] = [];
  for (const line of (setCookie ?? '').split('\n')) {
    const [pair = '', ...attrs] = line.split(';').map((s) => s.trim().toLowerCase());
    const name = line.split('=')[0]?.trim();
    if (!name || !pair.includes('=')) continue;
    const has = (a: string) => attrs.some((x) => x === a || x.startsWith(`${a}=`));
    const missing = [
      ...(https && !has('secure') ? ['Secure'] : []),
      ...(!has('httponly') ? ['HttpOnly'] : []),
      ...(!has('samesite') ? ['SameSite'] : []),
    ];
    if (missing.length) out.push({ name, missing });
  }
  return out;
}

const VERSION_HEADERS = ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version'];

export type PassiveInput = {
  url: string;
  headers?: Record<string, string>;
  html?: string;
  /** Inline scripts and same-site JS files the scanner fetched. */
  sources: { where: string; text: string }[];
  hash: (raw: string) => string;
  /** Section H, when it was built. */
  securityHeaders?: SecurityHeaders | null;
  /** Section E's SPF and DMARC, when DNS answered. */
  email?: { spf: unknown; dmarc: { policy: string | null } | null } | null;
  /** Section G. */
  certDaysLeft?: number | null;
  /** Does http:// end up on https://? null = unknown (port 80 closed, too slow). */
  httpsRedirect?: boolean | null;
  /** Source map URLs that turned out to be public. */
  publicSourceMaps?: string[];
};

/** Every §25 passive check except OSV, most severe first. */
export function passiveFindings(i: PassiveInput): Finding[] {
  const out = findSecrets(i.sources, i.hash);
  const add = (check: string, severity: Severity, title: string, details?: string[]) =>
    out.push({
      check,
      severity,
      title,
      ...(details?.length && { details: details.slice(0, MAX_LISTED) }),
    });
  const https = i.url.startsWith('https:');

  for (const c of i.securityHeaders?.checks ?? []) {
    if (c.points < c.max)
      add('header', c.max >= 25 ? 'medium' : 'low', `Weak security header: ${c.header}`, [c.note]);
  }
  for (const c of weakCookies(i.headers?.['set-cookie'], https)) {
    const sev = c.missing.includes('Secure') ? 'medium' : 'low';
    add('cookie', sev, `Cookie ${c.name} is missing ${c.missing.join(', ')}`);
  }
  const mixed = mixedContent(i.url, i.html ?? '');
  if (mixed.length)
    add('mixed-content', 'medium', 'Insecure http:// files on an https page', mixed);
  if (i.httpsRedirect === false)
    add('https-redirect', 'medium', 'http:// does not redirect to https://');
  if (typeof i.certDaysLeft === 'number' && i.certDaysLeft < 14)
    add(
      'certificate',
      'medium',
      i.certDaysLeft < 0
        ? 'Certificate has expired'
        : `Certificate expires in ${i.certDaysLeft} days`,
    );
  if (i.email) {
    const why = [
      ...(!i.email.spf ? ['No SPF record'] : []),
      ...(!i.email.dmarc ? ['No DMARC record'] : []),
      ...(i.email.dmarc?.policy === 'none' ? ['DMARC policy is p=none'] : []),
    ];
    if (why.length) add('email-spoofing', 'medium', 'Email from this domain can be spoofed', why);
  }
  if (i.publicSourceMaps?.length)
    add('source-map', 'low', 'Public source maps reveal the original code', i.publicSourceMaps);
  const noSri = scriptsWithoutSri(i.url, i.html ?? '');
  if (noSri.length) add('sri', 'low', 'Third-party scripts without integrity checks (SRI)', noSri);
  for (const h of VERSION_HEADERS) {
    const v = i.headers?.[h];
    if (v && /\d+\.\d+/.test(v)) add('version-leak', 'low', `Version leak in ${h} header`, [v]);
  }
  return sortFindings(out);
}
