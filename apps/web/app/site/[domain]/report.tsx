// The A–Z report body (PLAN §8). Server-rendered only. Almost everything here came from a stranger's
// page, so it is rendered as React text, and links only when they are http(s) (PLAN §13).
import { type Detection, groupByCategory, type Report, type SectionId } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import type { ReactNode } from 'react';
import { gradeOf, verdict } from '../../../lib/case.ts';
import type { HistoryRow } from '../../../lib/scans.ts';
import { iconPath } from '../../../lib/tech.ts';
import { VerdictCard } from './case-file.tsx';
import {
  ContactView,
  ErrorsView,
  PerformanceView,
  ThirdPartiesView,
  VerifiedView,
} from './extras.tsx';
import { SecurityView } from './security.tsx';
import { VibeView } from './vibe.tsx';

export const SECTIONS: [SectionId | 'P', string][] = [
  ['A', 'Technologies'],
  ['B', 'Hosting & network'],
  ['C', 'CDN / WAF'],
  ['D', 'DNS'],
  ['E', 'Email setup'],
  ['F', 'Verified services'],
  ['G', 'SSL/TLS'],
  ['H', 'Security headers'],
  ['I', 'SEO'],
  ['J', 'Performance'],
  ['K', 'Privacy & trackers'],
  ['L', 'Third parties'],
  ['M', 'Domain'],
  ['N', 'Social & contact'],
  ['O', 'Screenshot'],
  ['P', 'Stack history'],
  ['Q', 'Vibe score'],
  ['R', 'Security check'],
  ['S', 'Common errors'],
];

/** Search engines index only reports with real content (PLAN §8 SEO): at least one detected technology. */
export const detectionsOf = (report: Report | null): Detection[] => {
  const a = report?.sections.A;
  return a?.status === 'ok' && Array.isArray(a.data) ? (a.data as Detection[]) : [];
};

export const date = (d: Date | string) =>
  `${new Date(d).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/** A link only for http(s) URLs; anything else (javascript:, data:) renders as plain text. */
export function SafeLink({ href, children }: { href: unknown; children: ReactNode }) {
  const url = typeof href === 'string' ? URL.parse(href) : null;
  if (url?.protocol !== 'http:' && url?.protocol !== 'https:') return <>{children}</>;
  return (
    <a href={url.href} rel="nofollow ugc noopener noreferrer">
      {children}
    </a>
  );
}

/** Generic view for any JSON: sections without their own renderer still display, safely. */
export function Value({ v, depth = 0 }: { v: unknown; depth?: number }): ReactNode {
  if (v === null || v === undefined || v === '') return <span className="muted">none</span>;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'string') return <SafeLink href={v}>{v}</SafeLink>;
  if (typeof v !== 'object') return String(v);
  if (depth > 5) return <code>{JSON.stringify(v)}</code>; // deeper than any real section shape
  if (Array.isArray(v)) {
    if (v.length === 0) return <span className="muted">none</span>;
    return (
      <ul>
        {v.map((x, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered
          <li key={i}>
            <Value v={x} depth={depth + 1} />
          </li>
        ))}
      </ul>
    );
  }
  return <Fields rows={Object.entries(v)} depth={depth + 1} />;
}

function Fields({ rows, depth = 0 }: { rows: [string, unknown][]; depth?: number }) {
  return (
    <dl className="fields">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <Value v={value} depth={depth} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

const obj = (v: unknown) =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const at = (v: unknown, key: string) => obj(v)[key];

function Technologies({ detections }: { detections: Detection[] }) {
  if (detections.length === 0) return <p className="muted">No technologies detected.</p>;
  const known = defaultDb().bySlug;
  return groupByCategory(detections, defaultDb()).map((g) => (
    <div key={g.category} className="tech-group">
      <h3>{g.category}</h3>
      <ul className="techs tech-grid">
        {g.technologies.map((d) => {
          // Icons only for fingerprinted technologies: the file name comes from our pinned data, not the page.
          const icon = iconPath(known.get(d.slug)?.icon);
          return (
            <li key={d.slug} className="tech">
              <span className="tech-name">
                {icon ? (
                  // biome-ignore lint/performance/noImgElement: tiny fixed-size icons; next/image refuses SVG by default
                  <img src={icon} alt="" width={20} height={20} loading="lazy" />
                ) : (
                  <span className="tech-fallback" aria-hidden="true">
                    {String(d.name).slice(0, 1)}
                  </span>
                )}
                {/* Known technologies link to their own page (GS-25); that page links the website. */}
                {known.has(d.slug) ? (
                  <a href={`/technology/${d.slug}`}>{d.name}</a>
                ) : (
                  <SafeLink href={d.website}>{d.name}</SafeLink>
                )}
                {d.version && <span className="tech-version">{d.version}</span>}
              </span>
              {d.confidence < 100 && <span className="muted tech-sure">{d.confidence}% sure</span>}
              <details>
                <summary>Clues</summary>
                <Value v={[...new Set(d.evidence)]} />
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

// Section shapes come from apps/scanner (collectors/dns.ts, email.ts, tls.ts); read loosely, so a
// changed shape shows "none" instead of crashing the page.
/** Section E marks SPF/DMARC "unknown" when DNS didn't answer (GS-36); never show that as "none". */
const unknownIn = (d: unknown, what: string) => {
  const u = at(d, 'unknown');
  return Array.isArray(u) && u.includes(what) ? 'unknown (DNS did not answer)' : undefined;
};

const RENDERERS: Partial<Record<SectionId, (data: unknown, report: Report) => ReactNode>> = {
  A: (data) => <Technologies detections={Array.isArray(data) ? data : []} />,
  D: (d) => {
    const mx = at(d, 'mx');
    return (
      <Fields
        rows={[
          ['A', at(d, 'a')],
          ['AAAA', at(d, 'aaaa')],
          ['CNAME', at(d, 'cname')],
          [
            'MX',
            Array.isArray(mx) ? mx.map((m) => `${at(m, 'priority')} ${at(m, 'exchange')}`) : mx,
          ],
          ['NS', at(d, 'ns')],
          ['TXT', at(d, 'txt')],
          ['CAA', at(d, 'caa')],
          ['DMARC', at(d, 'dmarc')],
          ['No answer from DNS', at(d, 'unanswered')],
        ]}
      />
    );
  },
  E: (d) => (
    <Fields
      rows={[
        ['Provider', at(d, 'provider')],
        ['SPF', unknownIn(d, 'SPF') ?? at(at(d, 'spf'), 'record')],
        ['Sending services', at(d, 'sendingServices')],
        ['DMARC policy', unknownIn(d, 'DMARC') ?? at(at(d, 'dmarc'), 'policy')],
        ['DMARC record', at(at(d, 'dmarc'), 'record')],
      ]}
    />
  ),
  G: (d) => (
    <Fields
      rows={[
        ['Issuer', at(d, 'issuer')],
        ['Subject', at(d, 'subject')],
        ['Valid from', at(d, 'validFrom')],
        ['Valid to', at(d, 'validTo')],
        ['Days left', at(d, 'daysLeft')],
        ['Protocol', at(d, 'protocol')],
        ['Certificate valid', at(d, 'valid')],
        ['Error', at(d, 'error')],
      ]}
    />
  ),
  // shortcut: the `screenshots` Storage bucket isn't set up yet; show the image (signed URL + img-src in the CSP) once it is.
  O: () => <p className="muted">Screenshots are coming soon.</p>,
  R: (d) => <SecurityView data={d} />,
  F: (d) => <VerifiedView data={d} />,
  J: (d) => <PerformanceView data={d} />,
  L: (d) => <ThirdPartiesView data={d} />,
  N: (d) => <ContactView data={d} />,
  S: (d) => <ErrorsView data={d} />,
  Q: (d, r) => <VibeView data={d} url={r.url} />,
};

function SectionBody({ id, report }: { id: SectionId; report: Report }) {
  const s = report.sections[id];
  if (!s) return <p className="muted">Not collected in this scan.</p>;
  if (s.status !== 'ok') {
    return (
      <p className={`state state-${s.status}`}>
        {s.status === 'blocked' ? 'Blocked' : 'Unavailable'}: {s.reason}
      </p>
    );
  }
  return RENDERERS[id]?.(s.data, report) ?? <Value v={s.data} />;
}

function History({ rows }: { rows: HistoryRow[] }) {
  if (rows.length === 0) {
    return <p className="muted">No history yet. It builds up as the site is rescanned.</p>;
  }
  const names = defaultDb().bySlug;
  return (
    <ul className="history">
      {rows.map((h) => (
        <li key={h.technology}>
          {names.get(h.technology)?.name ?? h.technology}
          {h.version && ` ${h.version}`}: added {date(h.first_seen)}
          {h.removed_at ? `, removed ${date(h.removed_at)}` : `, last seen ${date(h.last_seen)}`}
        </li>
      ))}
    </ul>
  );
}

export function ReportView({ report, history }: { report: Report; history: HistoryRow[] }) {
  const grade = gradeOf(report);
  return SECTIONS.map(([id, title]) => {
    const v = id === 'P' ? null : verdict(id, report, grade);
    return (
      <section key={id} aria-labelledby={`s-${id}`} className="card exhibit">
        <h2 id={`s-${id}`}>
          <span className="sec-id">{id}</span> {title}
        </h2>
        {id === 'P' ? <History rows={history} /> : <SectionBody id={id} report={report} />}
        {v && <VerdictCard verdict={v} />}
      </section>
    );
  });
}
