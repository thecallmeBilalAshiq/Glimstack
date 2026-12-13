import type { Metadata } from 'next';
import { ISSUES_URL, REPO_URL } from '../../lib/site.ts';

export const metadata: Metadata = { title: 'Terms' };

export default function Terms() {
  return (
    <>
      <h1>Terms</h1>
      <ul>
        <li>Glimstack is free and provided as is, with no warranty.</li>
        <li>
          Reports are best guesses from public signals. They can be wrong or out of date, so check
          before you rely on them.
        </li>
        <li>
          Use it fairly: no automated mass scanning and no attempts to get around the daily limit.
        </li>
        <li>
          The detection engine and extension are open source under GPL-3.0. Technology fingerprints
          come from the community project enthec/webappanalyzer.{' '}
          <a href={REPO_URL}>See the source</a>.
        </li>
      </ul>
      <p>
        Questions: <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </>
  );
}
