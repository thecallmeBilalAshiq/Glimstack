import type { Metadata } from 'next';
import { ISSUES_URL } from '../../lib/site.ts';
import { Icon, PageHead } from '../ui.tsx';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <div className="wrap page narrow prose">
      <PageHead
        eyebrow="Legal"
        title="Privacy"
        lead="Glimstack is built to know as little about you as possible."
      />
      <ul className="check-list">
        <li>
          <Icon name="check" />
          <span>No accounts, no ads, and no tracking cookies.</span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            When you request a scan, we store a salted hash of your IP address with that request. We
            use it only to enforce the daily scan limit. We never store the IP address itself.
          </span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            Reports are public. They describe websites and the companies behind them. We do not
            collect data about people (names, personal emails or phone numbers).
          </span>
        </li>
        <li>
          <Icon name="check" />
          <span>
            The Chrome extension runs on your computer and sends nothing to us or anyone else.
          </span>
        </li>
        <li>
          <Icon name="check" />
          <span>Our hosting provider may keep short-lived request logs, as all web hosts do.</span>
        </li>
      </ul>
      <p>
        Questions: <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </div>
  );
}
