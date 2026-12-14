// /category/[slug]: the technologies in one category, and how many scanned sites use each (PLAN §8 "Pages").
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { db } from '../../../lib/db.ts';
import { categories, iconPath, siteCounts, techsIn } from '../../../lib/tech.ts';
import { PageHead } from '../../ui.tsx';

type Props = { params: Promise<{ slug: string }> };

/** The category's technologies, most used first, then by name. */
const load = cache(async (slug: string) => {
  const category = categories().get(slug);
  if (!category) return null;
  const counts = await siteCounts(db());
  const techs = techsIn(category.id)
    .map((t) => ({ ...t, sites: counts.get(t.slug) ?? 0 }))
    .sort((a, b) => b.sites - a.sites || a.name.localeCompare(b.name));
  return { category, techs, used: techs.some((t) => t.sites > 0) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const c = await load(slug);
  if (!c) return {};
  return {
    title: `${c.category.name} technologies`,
    description: `${c.category.name} technologies and how many websites use each, from Glimstack scans.`,
    alternates: { canonical: `/category/${slug}` },
    // A category no scanned site uses is thin content (PLAN §8 SEO).
    ...(!c.used && { robots: { index: false } }),
  };
}

export default async function CategoryPage({ params }: Props) {
  const c = await load((await params).slug);
  if (!c) notFound();
  return (
    <div className="wrap page">
      <PageHead
        eyebrow="Category"
        title={c.category.name}
        lead={`${c.techs.length} ${c.techs.length === 1 ? 'technology' : 'technologies'}, with the number of scanned sites using each.`}
      />
      <ul className="techs cat-grid">
        {c.techs.map((t) => {
          const icon = iconPath(t.icon);
          return (
            <li key={t.slug}>
              {/* biome-ignore lint/performance/noImgElement: tiny fixed-size icons; next/image refuses SVG by default */}
              {icon && <img src={icon} alt="" width={16} height={16} loading="lazy" />}{' '}
              <Link href={`/technology/${t.slug}`}>{t.name}</Link>{' '}
              <span className="muted">
                {t.sites} {t.sites === 1 ? 'site' : 'sites'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
