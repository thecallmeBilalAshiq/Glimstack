// Case-file pieces of the report (PLAN §23, GS-33): the grade card, the stack anatomy diagram and the
// verdict card. Plain HTML and CSS classes (the CSP allows no inline styles); all text is React text.
import type { Grade } from '@glimstack/engine';
import type { Layer, Verdict } from '../../../lib/case.ts';

const TONE_WORD = { good: 'Good', warn: 'Needs work', bad: 'Poor' } as const;

export function GradeCard({ grade }: { grade: Grade }) {
  return (
    <section className="card grade-card" aria-labelledby="grade-title">
      <div className="grade-top">
        <p className={`letter letter-${grade.letter ?? 'none'}`}>
          {grade.letter ?? '?'}
          <span className="visually-hidden">
            {grade.score === null ? ': not graded' : `, ${grade.score} out of 100`}
          </span>
        </p>
        <div>
          <h2 id="grade-title">Overall grade</h2>
          <p className="grade-score">
            {grade.score === null ? 'Not graded' : <strong>{grade.score}/100</strong>}
          </p>
          {grade.note && <p className="muted grade-note">{grade.note}</p>}
        </div>
      </div>
      <ul className="subscores">
        {grade.subScores.map((s) => (
          <li key={s.id}>
            <span className="sub-label">
              {s.label} <span className="muted">({s.weight}%)</span>
            </span>
            {s.score === null ? (
              <span className="muted">not measured</span>
            ) : (
              <>
                <span className="sub-value">{s.score}/100</span>
                <meter
                  aria-label={`${s.label} score`}
                  min={0}
                  max={100}
                  low={45}
                  high={75}
                  optimum={100}
                  value={s.score}
                />
              </>
            )}
            <details>
              <summary>Why</summary>
              <ul>
                {s.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StackAnatomy({ layers }: { layers: Layer[] }) {
  return (
    <section className="card anatomy-card" aria-labelledby="anatomy-title">
      <h2 id="anatomy-title">Stack anatomy</h2>
      <ol className="anatomy">
        {layers.map((l) => (
          <li key={l.layer}>
            <span className="layer">{l.layer}</span>
            {l.items.length ? (
              <span className="layer-items">
                {l.items.map((item) => (
                  <span key={item} className="chip chip-sm">
                    {item}
                  </span>
                ))}
              </span>
            ) : (
              <span className="muted">none found</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function VerdictCard({ verdict }: { verdict: Verdict }) {
  return (
    <p className={`verdict verdict-${verdict.tone}`}>
      <strong>Verdict: {TONE_WORD[verdict.tone]}.</strong> {verdict.text}
    </p>
  );
}
