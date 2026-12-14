// /compare/<a>/<b>: two sites side by side, differences highlighted (PLAN §23 Compare mode, GS-34).
// Every name here came from scanned pages: React text only.
import type { Grade, Report } from '@glimstack/engine';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { cache, Fragment, type ReactNode } from 'react';
import { anatomy, gradeOf, type Layer } from '../../../../lib/case.ts';
import { db } from '../../../../lib/db.ts';
import { loadSite } from '../../../../lib/scans.ts';
import { hostOf } from '../../../../lib/site.ts';
import { detectionsOf } from '../../../site/[domain]/report.tsx';

type Props = { params: Promise<{ a: string; b: string }> };

const load = cache((hostname: string) => loadSite(db(), hostname));

async function hostnames(params: Props['params']) {
  const p = await params;
  const [a, b] = [hostOf(p.a), hostOf(p.b)];
  return a && b ? { a, b, canonical: a === p.a && b === p.b } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await hostnames(params);
  if (!h) return {};
  const title = `${h.a} vs ${h.b}`;
  const description = `${h.a} and ${h.b} side by side: grade, stack and differences. Free from Glimstack.`;
  return {
    title,
    description,
    // Endless pairs of thin pages: shareable, not for search engines.
    robots: { index: false },
    openGraph: { title, description, images: [`/og/${h.a}/${h.b}`] },
    twitter: { card: 'summary_large_image' },
  };
}

/** Two cells, a then b; the higher score is marked, equal or unmeasured ones are not. */
const out = (v: number | null) => (v === null ? 'not measured' : `${v}/100`);
function Scores({
  x,
  y,
  texts = [out(x), out(y)],
}: {
  x: number | null;
  y: number | null;
  texts?: string[];
}) {
  return [x, y].map((v, i) => {
    const other = i ? x : y;
    const text = texts[i];
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: always two cells, a then b
      <td key={i}>
        {v !== null && other !== null && v > other ? (
          <mark>
            {text}
            <span className="visually-hidden"> (better)</span>
          </mark>
        ) : (
          text
        )}
      </td>
    );
  });
}

/** Items the other side lacks are marked. */
function Items({ items, other }: { items: string[]; other: string[] }): ReactNode {
  if (!items.length) return <span className="muted">none found</span>;
  return items.map((item, i) => (
    <span key={item}>
      {i > 0 && ', '}
      {other.includes(item) ? item : <mark>{item}</mark>}
    </span>
  ));
}

const letterOf = (g: Grade) => (g.letter ? `${g.letter} (${g.score}/100)` : 'not graded');

export default async function ComparePage({ params }: Props) {
  const h = await hostnames(params);
  if (!h) notFound();
  if (!h.canonical) redirect(`/compare/${h.a}/${h.b}`);
  const [sa, sb] = await Promise.all([load(h.a), load(h.b)]);
  const sides = [
    { host: h.a, report: sa.report },
    { host: h.b, report: sb.report },
  ];

  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="eyebrow">Compare</p>
        <h1 className="host">
          {h.a} <span className="muted">vs</span> {h.b}
        </h1>
        <p className="lead">Grades, sub-scores and stacks side by side.</p>
      </header>
      {sides.some((s) => !s.report) ? (
        <ul className="pending-list">
          {sides.map((s) =>
            s.report ? (
              <li key={s.host}>
                <a href={`/site/${s.host}`}>{s.host}</a> is ready.
              </li>
            ) : (
              <li key={s.host}>
                No report for {s.host} yet. <a href={`/site/${s.host}?scan=1`}>Scan now</a>, then
                come back to this page.
              </li>
            ),
          )}
        </ul>
      ) : (
        sa.report && sb.report && <Comparison a={h.a} b={h.b} ra={sa.report} rb={sb.report} />
      )}
    </div>
  );
}

function Comparison(props: { a: string; b: string; ra: Report; rb: Report }) {
  const [ga, gb] = [gradeOf(props.ra), gradeOf(props.rb)];
  const [la, lb] = [anatomy(props.ra), anatomy(props.rb)];
  const [ta, tb] = [detectionsOf(props.ra), detectionsOf(props.rb)].map((d) =>
    d.map((x) => x.name).sort(),
  ) as [string[], string[]];
  const layer = (l: Layer[], name: string) => l.find((x) => x.layer === name)?.items ?? [];

  const sides: [string, Grade][] = [
    [props.a, ga],
    [props.b, gb],
  ];
  return (
    <>
      <div className="versus">
        {sides.map(([host, g], i) => (
          <Fragment key={host}>
            {i > 0 && (
              <span className="vs" aria-hidden="true">
                VS
              </span>
            )}
            <div className="card versus-side">
              <p className={`letter letter-${g.letter ?? 'none'}`} aria-hidden="true">
                {g.letter ?? '?'}
              </p>
              <div>
                <a href={`/site/${host}`}>{host}</a>
                <p className="muted">{letterOf(g)}</p>
              </div>
            </div>
          </Fragment>
        ))}
      </div>
      <div className="card compare-card">
        <table className="compare">
          <caption className="muted">
            Highlighted: the better score, and technologies only one of the two sites uses.
          </caption>
          <thead>
            <tr>
              <th scope="col">Clue</th>
              <th scope="col">
                <a href={`/site/${props.a}`}>{props.a}</a>
              </th>
              <th scope="col">
                <a href={`/site/${props.b}`}>{props.b}</a>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Overall grade</th>
              <Scores x={ga.score} y={gb.score} texts={[letterOf(ga), letterOf(gb)]} />
            </tr>
            {ga.subScores.map((s, i) => (
              <tr key={s.id}>
                <th scope="row">{s.label}</th>
                <Scores x={s.score} y={gb.subScores[i]?.score ?? null} />
              </tr>
            ))}
            {la.map(({ layer: name }) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>
                  <Items items={layer(la, name)} other={layer(lb, name)} />
                </td>
                <td>
                  <Items items={layer(lb, name)} other={layer(la, name)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Technologies</h2>
      <dl className="fields diff">
        <div>
          <dt>Only {props.a}</dt>
          <dd>{ta.filter((t) => !tb.includes(t)).join(', ') || 'none'}</dd>
        </div>
        <div>
          <dt>Both</dt>
          <dd>{ta.filter((t) => tb.includes(t)).join(', ') || 'none'}</dd>
        </div>
        <div>
          <dt>Only {props.b}</dt>
          <dd>{tb.filter((t) => !ta.includes(t)).join(', ') || 'none'}</dd>
        </div>
      </dl>
    </>
  );
}
