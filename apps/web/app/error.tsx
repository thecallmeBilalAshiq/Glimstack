'use client';
// Unexpected server errors land here instead of Next's built-in error page, which styles itself with
// inline style attributes that the page CSP blocks (same reason as not-found.tsx).
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Something went wrong</h1>
      <p>This page failed to load. It's not something you did.</p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </>
  );
}
