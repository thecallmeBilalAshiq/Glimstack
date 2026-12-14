// The popup's results view (PLAN §7 "Popup UI"). Everything shown comes from the page or the
// fingerprints, so it is rendered as React text only; never as HTML.
import {
  type Detection,
  ENGINE_VERSION,
  FINGERPRINTS_VERSION,
  VIBE_LINE,
  type VibeScore,
} from '@glimstack/engine';
import { useId, useState } from 'react';

type Group = { category: string; technologies: Detection[] };

// The website's free Vercel address (D-078); change this one constant if a custom domain is added.
export const REPORT_BASE = 'https://glimstack.vercel.app/site/';

/** PLAN §24 Fairness: a prefilled GitHub issue to report a wrong vibe score (same as the website's). */
export const wrongScoreUrl = (host: string) =>
  `https://github.com/thecallmeBilalAshiq/Glimstack/issues/new?title=${encodeURIComponent(`Wrong vibe score: ${host}`)}`;

/** Only web and inline-image favicons; anything else (javascript:, chrome:) is dropped. */
export const safeImageUrl = (url: string | undefined): string | undefined =>
  url && /^(https?:\/\/|data:image\/)/i.test(url) ? url : undefined;

/** Plain-text summary for "Copy as text". */
export function toText(host: string, groups: Group[]): string {
  const lines = [`${host}: tech stack (Glimstack)`];
  for (const g of groups) {
    lines.push('', g.category);
    for (const d of g.technologies) lines.push(`- ${label(d)}`);
  }
  return lines.join('\n');
}

const label = (d: Detection) =>
  [d.name, d.version, d.confidence < 100 && `(${d.confidence}% sure)`].filter(Boolean).join(' ');

export function Report(props: {
  url: string;
  favIconUrl?: string;
  groups: Group[];
  detections: Detection[];
  headersOk: boolean;
  vibe?: VibeScore;
}) {
  const host = new URL(props.url).hostname;
  const favicon = safeImageUrl(props.favIconUrl);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(toText(host, props.groups));
    setCopied(true);
  };
  const exportJson = () => {
    const data = {
      url: props.url,
      engineVersion: ENGINE_VERSION,
      fingerprintsVersion: FINGERPRINTS_VERSION,
      detections: props.detections,
      vibe: props.vibe,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    a.download = `glimstack-${host}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <header className="top">
        {favicon && <img className="favicon" src={favicon} alt="" width={16} height={16} />}
        <h1 className="host">{host}</h1>
        <a href={REPORT_BASE + encodeURIComponent(host)} target="_blank" rel="noreferrer">
          Full report →
        </a>
      </header>
      {!props.headersOk && (
        <p className="note" role="note">
          Couldn't read this page's response headers, so header-based detections are skipped.
        </p>
      )}
      {props.groups.length === 0 ? (
        <p className="note">No technologies detected.</p>
      ) : (
        props.groups.map((g) => (
          <section key={g.category} aria-label={g.category}>
            <h2>{g.category}</h2>
            <ul className="techs">
              {g.technologies.map((d) => (
                <Tech key={d.slug} d={d} />
              ))}
            </ul>
          </section>
        ))
      )}
      {props.vibe && <Vibe v={props.vibe} host={host} />}
      <footer className="actions">
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy as text'}
        </button>
        <button type="button" onClick={exportJson}>
          Export JSON
        </button>
      </footer>
    </>
  );
}

/** D-013 wording; the clues are always shown, never behind a toggle (PLAN §24 Fairness). */
function Vibe({ v, host }: { v: VibeScore; host: string }) {
  return (
    <section aria-label="Vibe score" className="vibe">
      <p>
        <strong>Vibe score {v.score}%</strong>: {VIBE_LINE}.
      </p>
      <p>
        {v.label}
        {v.builder && `. Builder: ${v.builder}`}
      </p>
      {v.clues.length ? (
        <ul aria-label="Clues">
          {v.clues.map((c) => (
            <li key={c.what}>{c.what}</li>
          ))}
        </ul>
      ) : (
        <p className="note">No clues found.</p>
      )}
      <a href={wrongScoreUrl(host)} target="_blank" rel="noreferrer">
        Report a wrong score
      </a>
    </section>
  );
}

function Tech({ d }: { d: Detection }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li>
      <button
        type="button"
        className="tech"
        aria-label={label(d)}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <TechIcon d={d} />
        <span className="name">{d.name}</span>
        {d.version && <span className="version">{d.version}</span>}
        {d.confidence < 100 && (
          <span className="confidence" title="Confidence">
            {d.confidence}%
          </span>
        )}
      </button>
      {open && (
        <ul id={id} className="evidence" aria-label={`Evidence for ${d.name}`}>
          {[...new Set(d.evidence)].map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Bundled icon (fingerprints/upstream/icons), or the first letter when it's missing (D-022). */
function TechIcon({ d }: { d: Detection }) {
  const [failed, setFailed] = useState(false);
  if (!d.icon || failed)
    return (
      <span className="icon letter" aria-hidden="true">
        {d.name.charAt(0)}
      </span>
    );
  return (
    <img
      className="icon"
      src={`/icons/${encodeURIComponent(d.icon)}`}
      alt=""
      width={16}
      height={16}
      onError={() => setFailed(true)}
    />
  );
}
