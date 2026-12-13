import Link from 'next/link';

const EXAMPLES = ['github.com', 'stripe.com', 'vercel.com', 'wikipedia.org'];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ url?: string | string[] }>;
}) {
  const { url } = await searchParams;
  return (
    <>
      <h1>See what any website is built with</h1>
      <p>
        Enter a URL to get a free A–Z report: technologies, hosting, DNS, SSL, security headers, SEO
        and more.
      </p>

      {/* shortcut: plain GET back to this page until the Scan API (GS-21) exists, then POST /api/scans */}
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

      {typeof url === 'string' && url && (
        <p role="status">
          Scanning opens soon. We will report on <strong>{url.slice(0, 200)}</strong> here.
        </p>
      )}

      <h2>Try an example</h2>
      <ul>
        {EXAMPLES.map((site) => (
          <li key={site}>
            <Link href={{ pathname: '/', query: { url: site } }}>{site}</Link>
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
