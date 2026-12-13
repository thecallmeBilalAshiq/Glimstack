// Section R, the security check (PLAN §25). Details come from a stranger's page: text only, links
// only for http(s). Critical findings arrive here already withheld (lib/scans.ts → withholdCritical).
import { type Finding, SEVERITIES, type Security } from '@glimstack/engine';
import { SafeLink } from './report.tsx';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Row({ f }: { f: Finding }) {
  return (
    <li>
      <span className={`sev sev-${f.severity}`}>{f.severity}</span> {f.title}
      {f.masked && (
        <>
          {' '}
          <code>{f.masked}</code>
        </>
      )}
      {f.details && (
        <ul>
          {f.details.map((d) => (
            <li key={d}>
              <SafeLink href={d}>{d}</SafeLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function SecurityView({ data }: { data: unknown }) {
  const s = data as Partial<Security>;
  const findings = Array.isArray(s.findings) ? s.findings : [];
  const withheld = typeof s.withheldCritical === 'number' ? s.withheldCritical : 0;
  const counts = SEVERITIES.map(
    (sev) =>
      [
        sev,
        findings.filter((f) => f.severity === sev).length + (sev === 'critical' ? withheld : 0),
      ] as const,
  ).filter(([, n]) => n > 0);
  return (
    <>
      <p>
        {counts.length
          ? counts.map(([sev, n]) => `${n} ${sev}`).join(', ')
          : 'No issues found by the passive checks.'}
      </p>
      {withheld > 0 && (
        <p role="note">
          <span className="sev sev-critical">critical</span> {plural(withheld, 'critical issue')}{' '}
          found. Details are shown only to the site's verified owner.
        </p>
      )}
      {s.libraries?.status === 'unavailable' && (
        <p className="muted">Vulnerable-library check unavailable: {s.libraries.reason}</p>
      )}
      {findings.length > 0 && (
        <ul className="findings">
          {findings.map((f) => (
            <Row key={`${f.check}:${f.hash ?? f.title}`} f={f} />
          ))}
        </ul>
      )}
    </>
  );
}
