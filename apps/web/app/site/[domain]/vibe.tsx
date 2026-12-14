// Section Q, the vibe score (PLAN §24, GS-28), worded per D-013: it measures clues, it is no verdict,
// and the clues are always shown. Stored JSON is read loosely and rendered as React text only.
import { VIBE_LINE, type VibeScore } from '@glimstack/engine';
import { ISSUES_URL } from '../../../lib/site.ts';

/** PLAN §24 Fairness: owners can report a wrong score. A prefilled GitHub issue stands in for /contact. */
export const wrongScoreUrl = (host: string) =>
  `${ISSUES_URL}/new?title=${encodeURIComponent(`Wrong vibe score: ${host}`)}`;

export function VibeView({ data, url }: { data: unknown; url: string }) {
  const v = (data ?? {}) as Partial<VibeScore>;
  if (typeof v.score !== 'number') return <p className="muted">Not measured in this scan.</p>;
  const clues = Array.isArray(v.clues) ? v.clues : [];
  return (
    <>
      <p className="vibe-line">
        <strong>Vibe score {v.score}%</strong>: {VIBE_LINE}.
      </p>
      <p>
        {v.label}
        {v.builder && `. Builder: ${v.builder}`}
      </p>
      <h3>Clues</h3>
      {clues.length ? (
        <ul className="clues">
          {clues.map((c) => (
            <li key={String(c?.what)}>{String(c?.what)}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">No clues found.</p>
      )}
      <p className="muted">
        <a href={wrongScoreUrl(URL.parse(url)?.hostname ?? url)} rel="noopener noreferrer">
          Report a wrong score
        </a>
      </p>
    </>
  );
}
