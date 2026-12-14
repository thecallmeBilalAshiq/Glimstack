// Every notFound() lands here. Next's built-in 404 styles itself with inline style attributes, which
// the page CSP (proxy.ts, no 'unsafe-inline') blocks, so it rendered unstyled with console errors.
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap">
      <section className="card status-card">
        <p className="status-code">404</p>
        <h1>Page not found</h1>
        <p className="muted">
          Check the address, or <Link href="/">look up a website</Link> from the home page.
        </p>
        <p className="actions">
          <Link href="/" className="btn btn-primary">
            Scan a website
          </Link>
        </p>
      </section>
    </div>
  );
}
