// /technology/[slug]: what a technology is, and the scanned sites using it now (PLAN §8 "Pages").
import { slugify } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { db } from '../../../lib/db.ts';
import { categoriesOf, iconPath, SITES_PER_PAGE, sitesUsing } from '../../../lib/tech.ts';
import { date, SafeLink } from '../../site/[domain]/report.tsx';

type Props = { params: Promise<{ slug: string }> };

const load = cache((slug: string) => sitesUsing(db(), slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tech = defaultDb().bySlug.get((await params).slug);
  if (!tech) return {};
  const { total } = await load(tech.slug);
  return {
    title: `Websites using ${tech.name}`,
    description:
      `${total} scanned ${total === 1 ? 'site uses' : 'sites use'} ${tech.name}. ${tech.description ?? ''}`.trim(),
    alternates: { canonical: `/technology/${tech.slug}` },
    // A page with no sites is thin content (PLAN §8 SEO).
    ...(total === 0 && { robots: { index: false } }),
  };
}

export default async function TechnologyPage({ params }: Props) {
  const tech = defaultDb().bySlug.get((await params).slug);
  if (!tech) notFound();
  const { total, sites } = await load(tech.slug);
  const icon = iconPath(tech.icon);
  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="eyebrow">Technology</p>
        <h1 className="tech-title">
          {/* biome-ignore lint/performance/noImgElement: tiny fixed-size icons; next/image refuses SVG by default */}
          {icon && <img src={icon} alt="" width={32} height={32} />}
          {tech.name}
        </h1>
        {tech.description && <p className="lead">{tech.description}</p>}
      </header>
      <dl className="card fields info-card">
        <div>
          <dt>Categories</dt>
          <dd>
            {categoriesOf(tech).map((c, i) => (
              <span key={c.id}>
                {i > 0 && ', '}
                <Link href={`/category/${slugify(c.name)}`}>{c.name}</Link>
              </span>
            ))}
          </dd>
        </div>
        {tech.website && (
          <div>
            <dt>Website</dt>
            <dd>
              <SafeLink href={tech.website}>{tech.website}</SafeLink>
            </dd>
          </div>
        )}
      </dl>

      <h2>Sites using {tech.name}</h2>
      {total === 0 ? (
        <p className="muted">No scanned site uses {tech.name} yet.</p>
      ) : (
        <>
          <p className="muted">
            {total} {total === 1 ? 'site' : 'sites'}
            {total > SITES_PER_PAGE && `, showing the ${SITES_PER_PAGE} most recently seen`}.
          </p>
          <ul className="site-grid">
            {sites.map((s) => (
              <li key={s.hostname}>
                <Link href={`/site/${encodeURIComponent(s.hostname)}`}>{s.hostname}</Link>{' '}
                <span className="muted">seen {date(s.last_seen)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
