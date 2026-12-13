// Server-only: imported by route handlers and server components, never by a 'use client' file.
// The build check greps .next/static for the connection string (GS-21).
import postgres from 'postgres';

let client: postgres.Sql | undefined;

/** One pool per server process, opened on first use so builds and tests without a database still load. */
export function db(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  // prepare: false because Supabase's transaction pooler (the URL to use from Vercel) can't keep prepared statements.
  client ??= postgres(url, { max: 5, prepare: false, onnotice: () => {} });
  return client;
}
