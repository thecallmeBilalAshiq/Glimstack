// /sitemap.xml: only pages with real content (PLAN §8 SEO): static pages, technologies and categories
// at least one scanned site uses, and site reports with a current technology.
import { slugify } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { db } from '../lib/db.ts';
import { SITE_URL } from '../lib/site.ts';
import { recentSites, siteCounts } from '../lib/tech.ts';

/** The sitemap protocol's limit per file. */
const MAX_URLS = 50_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // read the database per request, never at build time
  const sql = db();
  const fp = defaultDb();
  const used = [...(await siteCounts(sql)).keys()].flatMap((s) => fp.bySlug.get(s) ?? []);
  const cats = new Set(
    used.flatMap((t) => t.categories.flatMap((id) => fp.categories.get(id)?.name ?? [])),
  );
  const pages = [
    ...['', '/extension', '/bot', '/privacy', '/terms'],
    ...used.map((t) => `/technology/${t.slug}`),
    ...[...cats].map((name) => `/category/${slugify(name)}`),
  ].map((path) => ({ url: `${SITE_URL}${path}` }));
  // shortcut: one file, so past ~50k URLs the oldest reports drop out; split with generateSitemaps + a sitemap index then.
  const sites = await recentSites(sql, MAX_URLS - pages.length);
  return [
    ...pages,
    ...sites.map((s) => ({
      url: `${SITE_URL}/site/${encodeURIComponent(s.hostname)}`,
      lastModified: s.seen,
    })),
  ];
}
