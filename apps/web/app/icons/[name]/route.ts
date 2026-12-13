// GET /icons/<name>: a technology icon from the pinned fingerprints (GS-25). Served from the
// engine's folder instead of copied into public/, so 19 MB isn't duplicated and only listed names resolve.
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { defaultDb } from '@glimstack/engine/fingerprints';

const TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png' };

let allowed: Set<string> | undefined;
const notFound = () => new Response('Not found', { status: 404 });

/** Next runs from apps/web, locally and on Vercel; next.config.ts traces this folder into the build. */
const iconDir = () => join(process.cwd(), '../../packages/engine/fingerprints/upstream/icons');

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  allowed ??= new Set(defaultDb().technologies.flatMap((t) => t.icon ?? []));
  const type = TYPES[name.split('.').pop() ?? ''];
  // Only names the fingerprints list, so no path a stranger types reaches the disk.
  if (!allowed.has(name) || basename(name) !== name || !type) return notFound();
  const body = await readFile(join(/* turbopackIgnore: true */ iconDir(), name)).catch(() => null); // listed but missing on disk (D-022)
  if (!body) return notFound();
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=2592000', // 30 days; names aren't content-hashed, so not immutable
      // An SVG opened directly is a document: no script, no external loads.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
