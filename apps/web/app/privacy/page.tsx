import type { Metadata } from 'next';
import { ISSUES_URL } from '../../lib/site.ts';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <>
      <h1>Privacy</h1>
      <ul>
        <li>No accounts, no ads, and no tracking cookies.</li>
        <li>
          When you request a scan, we store a salted hash of your IP address with that request. We
          use it only to enforce the daily scan limit. We never store the IP address itself.
        </li>
        <li>
          Reports are public. They describe websites and the companies behind them. We do not
          collect data about people (names, personal emails or phone numbers).
        </li>
        <li>The Chrome extension runs on your computer and sends nothing to us or anyone else.</li>
        <li>Our hosting provider may keep short-lived request logs, as all web hosts do.</li>
      </ul>
      <p>
        Questions: <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </>
  );
}
