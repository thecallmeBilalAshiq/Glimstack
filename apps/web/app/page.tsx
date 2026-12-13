import { normalizeTarget } from '@glimstack/url-safety';
import Link from 'next/link';
import { redirect } from 'next/navigation';

const EXAMPLES = ['github.com', 'stripe.com', 'vercel.com', 'wikipedia.org'];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ url?: string | string[] }>;
}) {
  const { url } = await searchParams;
  // The form lands here; a valid URL goes on to its report page, which scans behind Turnstile.
  const target = typeof url === 'string' && url ? normalizeTarget(url.slice(0, 2048)) : null;
  if (target?.ok) redirect(`/site/${target.hostname}?scan=1`);
  return (
    <>
      <h1>See what any website is built with</h1>
      <p>
        Enter a URL to get a free A–Z report: technologies, hosting, DNS, SSL, security headers, SEO
        and more.
      </p>

      <form className="scan" action="/" method="get">
        <label htmlFor="url">Website URL</label>
        <input
          id="url"
          name="url"
          type="text"
          inputMode="url"
          placeholder="example.com"
          autoComplete="off"
          spellCheck={false}
          maxLength={2048}
          required
        />
        <button type="submit">Scan</button>
      </form>

      {target && !target.ok && <p role="alert">{target.message}</p>}

      <h2>Try an example</h2>
      <ul>
        {EXAMPLES.map((site) => (
          <li key={site}>
            <Link href={`/site/${site}`}>{site}</Link>
          </li>
        ))}
      </ul>

      <h2>Check sites as you browse</h2>
      <p>
        The free Chrome extension shows a site's tech stack in one click, right on your computer.
      </p>
      <p>
        <Link className="button" href="/extension">
          Get the extension
        </Link>
      </p>
    </>
  );
}
