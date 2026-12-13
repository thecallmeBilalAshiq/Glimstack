// Technology and category pages, and the sitemap (GS-25, PLAN §8 "Pages", "SEO"). Server-only, like lib/db.ts.
// Names and descriptions come from the pinned fingerprints; "sites using X" from `domain_technologies`.
import { type Category, slugify, type Technology } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import type postgres from 'postgres';

/** Sites listed on one technology page. */
export const SITES_PER_PAGE = 200;

let cats: Map<string, Category> | undefined;

/** Category slug (slugified name; all 109 are unique, a test checks) → category. */
export const categories = () =>
  (cats ??= new Map([...defaultDb().categories.values()].map((c) => [slugify(c.name), c])));

export const techsIn = (categoryId: number): Technology[] =>
  defaultDb().technologies.filter((t) => t.categories.includes(categoryId));

export const categoriesOf = (t: Technology): Category[] =>
  t.categories.flatMap((id) => defaultDb().categories.get(id) ?? []);

/** `/icons/<name>` for a technology with an icon, served by app/icons/[name]/route.ts. */
export const iconPath = (icon: string | undefined) =>
  icon ? `/icons/${encodeURIComponent(icon)}` : undefined;

/** Sites whose current stack has this technology (removed_at is null), newest first, plus the total. */
export async function sitesUsing(sql: postgres.Sql, slug: string, limit = SITES_PER_PAGE) {
  const [rows, [total]] = await Promise.all([
    sql<{ hostname: string; last_seen: Date }[]>`
      select d.hostname, t.last_seen from domain_technologies t join domains d on d.id = t.domain_id
       where t.technology = ${slug} and t.removed_at is null
       order by t.last_seen desc, d.hostname limit ${limit}`,
    sql<{ n: number }[]>`
      select count(*)::int as n from domain_technologies where technology = ${slug} and removed_at is null`,
  ]);
  return { total: total?.n ?? 0, sites: [...rows] };
}

/** Technology slug → number of sites currently using it. Only technologies with at least one site. */
// shortcut: counts the whole live index on every call; cache it (or a materialized view) once it holds ~1M rows.
export async function siteCounts(sql: postgres.Sql): Promise<Map<string, number>> {
  const rows = await sql<{ technology: string; n: number }[]>`
    select technology, count(*)::int as n from domain_technologies
     where removed_at is null group by technology`;
  return new Map(rows.map((r) => [r.technology, r.n]));
}

/** Hosts whose report has real content (a current technology), most recently seen first. */
export const recentSites = (sql: postgres.Sql, limit: number) =>
  sql<{ hostname: string; seen: Date }[]>`
    select d.hostname, max(t.last_seen) as seen from domain_technologies t join domains d on d.id = t.domain_id
     where t.removed_at is null group by d.hostname order by seen desc, d.hostname limit ${limit}`;
