// Tests that need Postgres get their own throwaway database, migrated from supabase/migrations.
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { migrate } from '../db-migrate.ts';

/** Creates and migrates a fresh database next to `adminUrl`. Call `drop()` in afterAll. */
export async function freshDb(
  adminUrl: string,
): Promise<{ url: string; drop: () => Promise<void> }> {
  const name = `glimstack_test_${randomBytes(4).toString('hex')}`;
  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  await migrate(url.href);
  return {
    url: url.href,
    drop: async () => {
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}
