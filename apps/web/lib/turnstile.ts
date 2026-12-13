// Cloudflare Turnstile server check (PLAN §12). Tests stub global fetch, so no live network (D-030).
export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** True only when Cloudflare says the token is valid. Network errors fail closed. */
export async function verifyTurnstile(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new Error('TURNSTILE_SECRET_KEY is not set');
  if (!token || token.length > 2048) return false; // Cloudflare tokens are at most 2048 chars
  // No remoteip: Cloudflare doesn't need it, and we send it no more about visitors than the widget already does.
  const res = await fetch(SITEVERIFY, {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as { success?: unknown } | null;
  return data?.success === true;
}
