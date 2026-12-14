// Every notFound() lands here. Next's built-in 404 styles itself with inline style attributes, which
// the page CSP (proxy.ts, no 'unsafe-inline') blocks, so it rendered unstyled with console errors.
import Link from 'next/link';

export default function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        Check the address, or <Link href="/">look up a website</Link> from the home page.
      </p>
    </>
  );
}
