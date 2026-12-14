import { type NextRequest, NextResponse } from 'next/server';

// Next.js streams its page data in inline scripts, so a per-request nonce (not 'unsafe-inline') allows
// exactly those. Next reads the nonce from the request's CSP header. Cost: every page renders dynamically.
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development'; // React's dev overlay needs eval and inline styles
  const csp = [
    "default-src 'self'",
    // challenges.cloudflare.com: the Turnstile widget (GS-21). CSP3 browsers trust it via 'strict-dynamic'; older ones via the host.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    'frame-src https://challenges.cloudflare.com',
    "img-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // Static files, icons (their route sets its own CSP), share-card images and link prefetches are not
  // pages, so they need no page CSP.
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|icons/|og/).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
