// Usage: DATABASE_URL=postgres://… pnpm db:migrate
// Applies supabase/migrations/*.sql in name order, each once and in its own transaction. For local and
// test databases; production applies the same files with the Supabase CLI (`supabase db push`).
import { readdirSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

const DIR = new URL('../supabase/migrations/', import.meta.url);

/** Applies pending migrations and returns their file names. */
export async function migrate(url: string): Promise<string[]> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    // Own schema, so `public` holds only app tables (all of them RLS-locked).
    await sql`create schema if not exists migrations`;
    await sql`create table if not exists migrations.applied (name text primary key, applied_at timestamptz not null default now())`;
    const done = new Set((await sql`select name from migrations.applied`).map((r) => r.name));
    const applied: string[] = [];
    for (const name of readdirSync(DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      if (done.has(name)) continue;
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(new URL(name, DIR), 'utf8'));
        await tx`insert into migrations.applied (name) values (${name})`;
      });
      applied.push(name);
    }
    return applied;
  } finally {
    await sql.end();
  }
}

if (import.meta.main) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }
  const applied = await migrate(url);
  console.log(applied.length ? `applied ${applied.join(', ')}` : 'nothing to apply');
}
