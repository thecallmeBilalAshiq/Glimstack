// POST /api/verify { domain, token } (GS-31): a new owner token for a scanned domain. Checks run like
// POST /api/verify: domain, Turnstile, daily limit. The token goes back once, in the body and an httpOnly cookie.
import { normalizeTarget } from '@glimstack/url-safety';
import { db } from '../../../lib/db.ts';
import { issueToken, ownerCookie, PREFIX, recentTokens, TOKEN_LIMIT } from '../../../lib/owner.ts';
import { clientIp, fail, hashIp } from '../../../lib/scans.ts';
import { verifyTurnstile } from '../../../lib/turnstile.ts';

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { domain?: unknown; token?: unknown };
    const target = normalizeTarget(
      typeof body?.domain === 'string' ? body.domain.slice(0, 2048) : '',
    );
    if (!target.ok) return fail(400, target.code, target.message);
    if (!(await verifyTurnstile(typeof body?.token === 'string' ? body.token : ''))) {
      return fail(403, 'turnstile_failed', 'The bot check failed. Please try again.');
    }

    const sql = db();
    const ipHash = hashIp(clientIp(request.headers));
    // shortcut: count-then-insert isn't atomic, so parallel requests can pass the limit by a few; fine at our scale.
    const recent = await recentTokens(sql, ipHash);
    if (recent.count >= TOKEN_LIMIT) {
      return fail(429, 'rate_limited', `You can get ${TOKEN_LIMIT} owner tokens a day.`, {
        'Retry-After': String(recent.retryAfter),
      });
    }
    const token = await issueToken(sql, target.hostname, ipHash);
    if (!token) return fail(404, 'not_scanned', 'Scan this site first, then verify it.');
    return Response.json(
      { domain: target.hostname, record: PREFIX + token },
      {
        headers: {
          'Set-Cookie': ownerCookie(target.hostname, token),
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    console.error('POST /api/verify', error);
    return fail(500, 'internal', 'Something went wrong. Please try again.');
  }
}
