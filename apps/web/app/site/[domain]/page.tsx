// /site/[domain]: the A–Z report people share (PLAN §8), server-rendered from the latest finished scan.
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { anatomy, caseLabel, gradeOf } from '../../../lib/case.ts';
import { db } from '../../../lib/db.ts';
import { COOKIE, ownerState } from '../../../lib/owner.ts';
import { loadSite } from '../../../lib/scans.ts';
import { hostOf } from '../../../lib/site.ts';
import { GradeCard, StackAnatomy } from './case-file.tsx';
import { ExportButtons, ScanControls } from './controls.tsx';
import { OwnerNote } from './owner.tsx';
import { date, detectionsOf, ReportView } from './report.tsx';

type Props = {
  params: Promise<{ domain: string }>;
  searchParams: Promise<{ scan?: string | string[] }>;
};

// generateMetadata and the page share one load per request.
const load = cache((hostname: string, owner = false) => loadSite(db(), hostname, owner));

/** The canonical hostname, or null when the path isn't a public domain. */
async function hostnameOf(params: Props['params']) {
  return hostOf((await params).domain);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hostname = await hostnameOf(params);
  if (!hostname) return {};
  // (hostname, false) exactly as the page calls it: React's cache keys on the argument list.
  const names = detectionsOf((await load(hostname, false)).report).map((d) => d.name);
  const title = `${hostname} tech stack`;
  const description = names.length
    ? `${hostname} uses ${names.slice(0, 8).join(', ')}${names.length > 8 ? ' and more' : ''}. Free A–Z report by Glimstack.`
    : `What ${hostname} is built with: technologies, hosting, DNS, SSL and more.`;
  return {
    title,
    description,
    alternates: { canonical: `/site/${hostname}` },
    // The share card (GS-34): link previews show the grade card image.
    openGraph: { title, description, url: `/site/${hostname}`, images: [`/og/${hostname}`] },
    twitter: { card: 'summary_large_image' },
    // Failed, missing or empty scans stay out of search results (PLAN §8 SEO).
    ...(names.length === 0 && { robots: { index: false } }),
  };
}

export default async function SitePage({ params, searchParams }: Props) {
  const hostname = await hostnameOf(params);
  if (!hostname) notFound();
  if (hostname !== (await params).domain) redirect(`/site/${hostname}`);

  // Critical security details only for the DNS-verified owner (GS-31); everyone else gets a count.
  const owner =
    (await ownerState(db(), hostname, (await cookies()).get(COOKIE)?.value)) === 'verified';
  const site = await load(hostname, owner);
  const fresh = site.finishedAt && Date.now() - site.finishedAt.getTime() < 86_400_000;
  return (
    <>
      {site.caseNo !== null && <p className="case-no">{caseLabel(site.caseNo)}</p>}
      <h1>{hostname}</h1>
      {site.report ? (
        <p className="muted">
          Scanned{' '}
          <time dateTime={site.finishedAt?.toISOString()}>{date(site.finishedAt ?? '')}</time>
        </p>
      ) : (
        <p>No report for this site yet.</p>
      )}
      {site.lastFailed && <p role="alert">The last scan of this site failed.</p>}
      {fresh && !site.pendingId ? (
        <p className="muted">
          Reports are cached for 24 hours, so a rescan opens a day after the last one.
        </p>
      ) : (
        <ScanControls
          domain={hostname}
          label={site.report ? 'Rescan' : 'Scan now'}
          pendingId={site.pendingId}
          autoStart={(await searchParams).scan === '1'}
        />
      )}
      {site.report && (
        <>
          <GradeCard grade={gradeOf(site.report)} />
          <StackAnatomy layers={anatomy(site.report)} />
          <form className="scan" action={`/compare/${hostname}`} method="get">
            <label htmlFor="compare-with">Compare with a competitor</label>
            <input id="compare-with" name="with" placeholder="competitor.com" required />
            <button type="submit">Compare</button>
          </form>
          <OwnerNote hostname={hostname} owner={owner} report={site.report} />
          <ExportButtons report={site.report} domain={hostname} />
          <ReportView report={site.report} history={site.history} />
        </>
      )}
    </>
  );
}
