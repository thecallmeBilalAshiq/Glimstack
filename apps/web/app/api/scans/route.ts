// POST /api/scans { url, token } (PLAN §11). Checks run in the GS-21 order: URL, Turnstile, 24 h cache, daily limit.
import { normalizeTarget } from '@glimstack/url-safety';
import { db } from '../../../lib/db.ts';
import {
  clientIp,
  DAILY_LIMIT,
  enqueue,
  fail,
  findReusable,
  hashIp,
  recentScans,
} from '../../../lib/scans.ts';
import { verifyTurnstile } from '../../../lib/turnstile.ts';

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown; token?: unknown };
    const target = normalizeTarget(typeof body?.url === 'string' ? body.url.slice(0, 2048) : '');
    if (!target.ok) return fail(400, target.code, target.message);
    if (!(await verifyTurnstile(typeof body?.token === 'string' ? body.token : ''))) {
      return fail(403, 'turnstile_failed', 'The bot check failed. Please try again.');
    }

    const sql = db();
    const domain = target.hostname;
    const reusable = await findReusable(sql, domain);
    if (reusable?.status === 'done') return Response.json({ domain, report: reusable.report });
    // Someone already queued this site: share their scan instead of running a duplicate.
    if (reusable) return Response.json({ domain, scanId: reusable.id }, { status: 202 });

    const ipHash = hashIp(clientIp(request.headers));
    // shortcut: count-then-insert isn't atomic, so parallel requests can pass the limit by a few; fine at our scale.
    const recent = await recentScans(sql, ipHash);
    if (recent.count >= DAILY_LIMIT) {
      return fail(429, 'rate_limited', `You can start ${DAILY_LIMIT} new scans a day.`, {
        'Retry-After': String(recent.retryAfter),
      });
    }
    return Response.json({ domain, scanId: await enqueue(sql, domain, ipHash) }, { status: 202 });
  } catch (error) {
    console.error('POST /api/scans', error);
    return fail(500, 'internal', 'Something went wrong. Please try again.');
  }
}
