'use client';
// Unexpected server errors land here instead of Next's built-in error page, which styles itself with
// inline style attributes that the page CSP blocks (same reason as not-found.tsx).
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap">
      <section className="card status-card">
        <p className="status-code">Error</p>
        <h1>Something went wrong</h1>
        <p className="muted">This page failed to load. It's not something you did.</p>
        <p className="actions">
          <button type="button" className="btn btn-primary" onClick={reset}>
            Try again
          </button>
          <a href="/" className="btn btn-ghost">
            Home
          </a>
        </p>
      </section>
    </div>
  );
}
