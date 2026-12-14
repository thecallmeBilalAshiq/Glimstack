// /site/[domain]: the A–Z report people share (PLAN §8), server-rendered from the latest finished scan.
import type { SectionId } from '@glimstack/engine';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { anatomy, caseLabel, gradeOf } from '../../../lib/case.ts';
import { db } from '../../../lib/db.ts';
import { COOKIE, ownerState } from '../../../lib/owner.ts';
import { loadSite } from '../../../lib/scans.ts';
import { hostOf } from '../../../lib/site.ts';
import { Icon } from '../../ui.tsx';
import { GradeCard, StackAnatomy } from './case-file.tsx';
import { ExportButtons, ScanControls } from './controls.tsx';
import { OwnerNote } from './owner.tsx';
import { date, detectionsOf, ReportView, SECTIONS } from './report.tsx';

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
  const autoStart = (await searchParams).scan === '1';

  // No finished report yet: one centred card that explains, runs the bot check and starts the scan.
  if (!site.report) {
    return (
      <div className="wrap empty-wrap">
        <section className="card empty-card" aria-labelledby="site-title">
          <span className="empty-icon">
            <Icon name="search" size={26} />
          </span>
          <h1 id="site-title" className="host">
            {hostname}
          </h1>
          <p>
            {site.pendingId ? 'A scan of this site is under way.' : 'No report for this site yet.'}
          </p>
          <p className="muted">
            Glimstack loads the page once in a real browser, like a visitor, and builds the A–S
            report. It usually takes under a minute.
          </p>
          {site.lastFailed && (
            <p role="alert" className="alert">
              <Icon name="alert" />
              The last scan of this site failed.
            </p>
          )}
          <ScanControls
            domain={hostname}
            label="Scan now"
            pendingId={site.pendingId}
            autoStart={autoStart}
          />
        </section>
      </div>
    );
  }

  const grade = gradeOf(site.report);
  const report = site.report;
  const judged = SECTIONS.filter(([id]) => id !== 'P');
  const collected = judged.filter(([id]) => report.sections[id as SectionId]?.status === 'ok');
  const seconds = Math.round((Date.parse(report.finishedAt) - Date.parse(report.startedAt)) / 1000);
  return (
    <div className="wrap report-page">
      <header className="report-head">
        <div className="report-id">
          {site.caseNo !== null && <p className="case-no">{caseLabel(site.caseNo)}</p>}
          <h1 className="host">{hostname}</h1>
          <p className="meta">
            <Icon name="clock" size={16} />
            Scanned{' '}
            <time dateTime={site.finishedAt?.toISOString()}>{date(site.finishedAt ?? '')}</time>
          </p>
          {site.lastFailed && (
            <p role="alert" className="alert">
              <Icon name="alert" />
              The last scan of this site failed.
            </p>
          )}
          <div className="report-actions">
            {fresh && !site.pendingId ? (
              <p className="meta">
                Reports are cached for 24 hours, so a rescan opens a day after the last one.
              </p>
            ) : (
              <ScanControls
                domain={hostname}
                label="Rescan"
                pendingId={site.pendingId}
                autoStart={autoStart}
                quiet
              />
            )}
            <ExportButtons report={site.report} domain={hostname} />
          </div>
          <dl className="stats">
            <div>
              <dt>Technologies</dt>
              <dd>{detectionsOf(report).length}</dd>
            </div>
            <div>
              <dt>Sections</dt>
              <dd>
                {collected.length}
                <span className="muted">/{judged.length}</span>
              </dd>
            </div>
            <div>
              <dt>Scan time</dt>
              <dd>{Number.isFinite(seconds) ? `${seconds} s` : '—'}</dd>
            </div>
          </dl>
          <form className="compare-form" action={`/compare/${hostname}`} method="get">
            <label htmlFor="compare-with">Compare with a competitor</label>
            <span className="inline-field">
              <input id="compare-with" name="with" placeholder="competitor.com" required />
              <button type="submit" className="btn btn-secondary">
                <Icon name="compare" size={18} />
                Compare
              </button>
            </span>
          </form>
        </div>
        <GradeCard grade={grade} />
      </header>
      <OwnerNote hostname={hostname} owner={owner} report={site.report} />
      <StackAnatomy layers={anatomy(site.report)} />
      <div className="report-layout">
        <nav className="toc" aria-label="Report sections">
          <p className="toc-title">Sections</p>
          <ol>
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#s-${id}`}>
                  <span className="sec-id">{id}</span>
                  <span className="toc-label">{title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="sections">
          <ReportView report={site.report} history={site.history} />
        </div>
      </div>
    </div>
  );
}
