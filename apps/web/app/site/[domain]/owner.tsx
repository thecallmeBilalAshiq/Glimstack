// The owner line on the report (GS-31): a verify link while critical details are withheld, a notice once verified.
import type { Report, Security } from '@glimstack/engine';

export function OwnerNote(props: { hostname: string; owner: boolean; report: Report }) {
  if (props.owner) {
    return (
      <p role="note" className="note note-good">
        You verified that you own this site, so critical security details are shown. They lock again
        when its <code>glimstack-verify</code> TXT record is removed.
      </p>
    );
  }
  const r = props.report.sections?.R;
  const withheld = r?.status === 'ok' ? ((r.data as Security).withheldCritical ?? 0) : 0;
  if (!withheld) return null;
  return (
    <p role="note" className="note">
      Own this site? <a href={`/site/${props.hostname}/verify`}>Verify it by DNS</a> to see the
      critical security details.
    </p>
  );
}
