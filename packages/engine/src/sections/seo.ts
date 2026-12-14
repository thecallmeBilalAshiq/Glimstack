// Section I: on-page SEO basics (PLAN §8 row I). Regex over the rendered HTML: the engine is pure,
// so there's no DOM here, and these tags are simple enough.

export type Sitemap = { url: string; found: boolean; urls: number; index: boolean };
export type Seo = {
  title: string | null;
  description: string | null;
  canonical: string | null;
  h1: string[];
  hreflang: string[];
  robotsMeta: string | null;
  openGraph: Record<string, string>;
  twitter: Record<string, string>;
  jsonLdTypes: string[];
  robotsTxt: boolean;
  sitemap: Sitemap | null;
};

const decode = (s: string) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const attr = (tag: string, name: string) =>
  tag
    .match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
    ?.slice(1)
    .find((v) => v !== undefined) ?? null;
const cap = (s: string) => s.slice(0, 300);
// Page HTML is a stranger's: tags use [^<>] and bodies stop at the next opening tag, so a page of
// unclosed `<h1>` or `<link` can't make a regex rescan to the end from every start (quadratic).

export function buildSeo(input: {
  html: string;
  meta: Record<string, string[]>;
  robots?: string;
  sitemap?: Sitemap | null;
}): Seo {
  const { html, meta } = input;
  const first = (k: string) => meta[k]?.[0] ?? null;
  const links = html.match(/<link\b[^<>]*>/gi) ?? [];
  const rel = (r: string) =>
    links.filter((l) => attr(l, 'rel')?.toLowerCase().split(/\s+/).includes(r));
  const prefixed = (p: string) =>
    Object.fromEntries(
      Object.entries(meta)
        .filter(([k]) => k.startsWith(p))
        .map(([k, v]) => [k, cap(v[0] ?? '')]),
    );
  const types = new Set<string>();
  for (const m of html.matchAll(
    /<script\b[^<>]*type\s*=\s*["']?application\/ld\+json["']?[^<>]*>((?:(?!<script\b)[\s\S])*?)<\/script>/gi,
  )) {
    try {
      const walk = (v: unknown): void => {
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === 'object') {
          const t = (v as Record<string, unknown>)['@type'];
          for (const x of Array.isArray(t) ? t : [t]) if (typeof x === 'string') types.add(x);
          walk((v as Record<string, unknown>)['@graph']);
        }
      };
      walk(JSON.parse(m[1] ?? ''));
    } catch {} // broken JSON-LD is common; it just adds no types
  }
  const title = html.match(/<title\b[^<>]*>((?:(?!<title\b)[\s\S])*?)<\/title>/i)?.[1];
  return {
    title: title === undefined ? null : cap(decode(title)),
    description: first('description'),
    canonical:
      rel('canonical')
        .map((l) => attr(l, 'href'))
        .find(Boolean) ?? null,
    h1: [...html.matchAll(/<h1\b[^<>]*>((?:(?!<h1\b)[\s\S])*?)<\/h1>/gi)]
      .map((m) => cap(decode(m[1] ?? '')))
      .slice(0, 10),
    hreflang: [
      ...new Set(
        rel('alternate')
          .map((l) => attr(l, 'hreflang'))
          .filter((h): h is string => !!h),
      ),
    ].slice(0, 50),
    robotsMeta: first('robots'),
    openGraph: prefixed('og:'),
    twitter: prefixed('twitter:'),
    jsonLdTypes: [...types].sort(),
    robotsTxt: Boolean(input.robots),
    sitemap: input.sitemap ?? null,
  };
}
