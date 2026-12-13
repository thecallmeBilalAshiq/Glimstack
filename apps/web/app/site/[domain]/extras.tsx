// Sections F, J, L, N and S (GS-26, GS-32). Everything here came from a stranger's site or DNS: text
// only, links only through SafeLink (http/https). Emails and phones are shown as text, never as
// mailto:/tel: links. Shapes are read loosely so an old report renders "none" instead of crashing.
import type {
  CommonError,
  Contact,
  Performance,
  ThirdParties,
  VerifiedServices,
} from '@glimstack/engine/sections';
import { SafeLink, Value } from './report.tsx';

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? v : []);
const muted = (text: string) => <p className="muted">{text}</p>;

export function VerifiedView({ data }: { data: unknown }) {
  const services = list<VerifiedServices['services'][number]>((data as VerifiedServices)?.services);
  if (services.length === 0) return muted('No verification records in DNS.');
  return (
    <ul>
      {services.map((s) => (
        <li key={`${s.name} ${s.record}`}>
          {s.name} <code>{s.record}</code>
        </li>
      ))}
    </ul>
  );
}

export function ThirdPartiesView({ data }: { data: unknown }) {
  const owners = list<ThirdParties['owners'][number]>((data as ThirdParties)?.owners);
  if (owners.length === 0) return muted('The page contacted no outside hosts.');
  return (
    <>
      <p>
        {(data as ThirdParties).hosts} outside hosts, run by {owners.length} companies.
      </p>
      <ul>
        {owners.map((o) => (
          <li key={o.owner}>
            <strong>{o.owner}</strong>: {list<string>(o.hosts).join(', ')}
          </li>
        ))}
      </ul>
    </>
  );
}

export function ContactView({ data }: { data: unknown }) {
  const c = (data ?? {}) as Partial<Contact>;
  const social = list<Contact['social'][number]>(c.social);
  const emails = list<string>(c.emails);
  const phones = list<string>(c.phones);
  if (!social.length && !emails.length && !phones.length)
    return muted('No social profiles or company contact details on the page.');
  return (
    <dl className="fields">
      <div>
        <dt>Social</dt>
        <dd>
          {social.length ? (
            <ul>
              {social.map((s) => (
                <li key={s.url}>
                  {s.network}: <SafeLink href={s.url}>{s.url}</SafeLink>
                </li>
              ))}
            </ul>
          ) : (
            <span className="muted">none</span>
          )}
        </dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{emails.length ? emails.join(', ') : <span className="muted">none</span>}</dd>
      </div>
      <div>
        <dt>Phone</dt>
        <dd>{phones.length ? phones.join(', ') : <span className="muted">none</span>}</dd>
      </div>
    </dl>
  );
}

const VITALS: [string, string, (v: number) => string][] = [
  ['lcp', 'Largest Contentful Paint', (v) => `${(v / 1000).toFixed(1)} s`],
  ['inp', 'Interaction to Next Paint', (v) => `${v} ms`],
  ['cls', 'Cumulative Layout Shift', (v) => String(v)],
  ['fcp', 'First Contentful Paint', (v) => `${(v / 1000).toFixed(1)} s`],
  ['ttfb', 'Time to First Byte', (v) => `${v} ms`],
  ['tbt', 'Total Blocking Time (lab)', (v) => `${v} ms`],
];
type Rated = Record<string, { value: number; rating: string } | undefined> | null | undefined;
const cell = (r: Rated, key: string, fmt: (v: number) => string) => {
  const m = r?.[key];
  return m && typeof m.value === 'number' ? `${fmt(m.value)} (${m.rating})` : '—';
};

export function PerformanceView({ data }: { data: unknown }) {
  const p = (data ?? {}) as Partial<Performance>;
  const v = p.vitals;
  return (
    <>
      <Value
        v={{
          'load time': p.loadMs == null ? null : `${(p.loadMs / 1000).toFixed(1)} s`,
          'page weight': typeof p.bytes === 'number' ? `${(p.bytes / 1024).toFixed(0)} KB` : null,
          requests: p.requests,
          'third-party share':
            typeof p.thirdPartyShare === 'number'
              ? `${Math.round(p.thirdPartyShare * 100)}%`
              : null,
          redirects: p.redirects,
        }}
      />
      <h3>Core Web Vitals</h3>
      {v ? (
        <>
          {typeof v.score === 'number' && (
            <p>PageSpeed performance score: {v.score}/100 (mobile)</p>
          )}
          <table>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">Real users (p75, 28 days)</th>
                <th scope="col">Lab run</th>
              </tr>
            </thead>
            <tbody>
              {VITALS.map(([key, label, fmt]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{cell(v.field, key, fmt)}</td>
                  <td>{cell(v.lab, key, fmt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!v.field && muted('Google has no real-user data for this site yet.')}
        </>
      ) : (
        muted('Not measured in this scan.')
      )}
    </>
  );
}

export function ErrorsView({ data }: { data: unknown }) {
  const errors = list<CommonError>((data as { errors?: unknown })?.errors);
  const checked = (data as { linksChecked?: number })?.linksChecked;
  const a11y = (data as { a11yChecked?: boolean })?.a11yChecked === true;
  return (
    <>
      {errors.length === 0 ? (
        muted('No common errors found.')
      ) : (
        <ul className="findings">
          {errors.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a static list, never reordered
            <li key={i}>
              <strong>{e.title}</strong>
              <p>{e.tip}</p>
              {list<string>(e.items).length > 0 && (
                <details>
                  <summary>Details</summary>
                  <ul>
                    {list<string>(e.items).map((item, j) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: items can repeat; never reordered
                      <li key={j}>
                        <code>{item}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {typeof checked === 'number' && (
        <p className="muted">
          {checked} links checked.{' '}
          {a11y
            ? 'Accessibility checked with axe-core (WCAG 2 A/AA).'
            : 'Accessibility was not checked in this scan.'}
        </p>
      )}
    </>
  );
}
