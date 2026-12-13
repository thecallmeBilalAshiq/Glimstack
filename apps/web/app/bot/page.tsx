import type { Metadata } from 'next';
import { BOT_USER_AGENT, ISSUES_URL } from '../../lib/site.ts';

export const metadata: Metadata = { title: 'GlimstackBot' };

export default function Bot() {
  return (
    <>
      <h1>GlimstackBot</h1>
      <p>Our scanner identifies itself with this User-Agent:</p>
      <pre>
        <code>{BOT_USER_AGENT}</code>
      </pre>

      <h2>What it does</h2>
      <p>
        It visits a site only when someone asks Glimstack for a report on it. A report is cached for
        24 hours, so it usually visits a site at most once a day. It loads the page in a normal
        browser and reads <code>robots.txt</code>, <code>sitemap.xml</code>, DNS and the SSL
        certificate.
      </p>

      <h2>Passive only</h2>
      <p>
        It sends only the requests a normal visitor's browser would send. It never tries logins,
        guesses hidden paths, sends attack payloads, or tries to get past bot protection. If a site
        blocks it, the report says so.
      </p>

      <h2>Block it</h2>
      <p>
        Add this to your <code>robots.txt</code>:
      </p>
      <pre>
        <code>{'User-agent: GlimstackBot\nDisallow: /'}</code>
      </pre>
      <p>
        Or block the User-Agent at your firewall. To reach us,{' '}
        <a href={ISSUES_URL}>open an issue on GitHub</a>.
      </p>
    </>
  );
}
