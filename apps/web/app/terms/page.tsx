import type { Metadata } from 'next';
import { ISSUES_URL, REPO_URL } from '../../lib/site.ts';
import { Icon, PageHead } from '../ui.tsx';

export const metadata: Metadata = { title: 'Terms' };

export default function Terms() {
  return (
    <div className="wrap page narrow prose">
      <PageHead eyebrow="Legal" title="Terms" lead="Short and plain. Please read them." />
      <ul className="check-list">
        <li>
          <Icon name="check" />
          <span>Glimstack is free and provided as is, with no warranty.</span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            Reports are best guesses from public signals. They can be wrong or out of date, so check
            before you rely on them.
          </span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            Use it fairly: no automated mass scanning and no attempts to get around the daily limit.
          </span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            The detection engine and extension are open source under GPL-3.0. Technology
            fingerprints come from the community project enthec/webappanalyzer.{' '}
            <a href={REPO_URL}>See the source</a>.
          </span>
        </li>
      </ul>
      <p>
        Questions: <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </div>
  );
}
