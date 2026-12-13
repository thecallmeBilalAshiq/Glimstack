import type { NextConfig } from 'next';

// Content-Security-Policy is set per request in proxy.ts, because it carries a fresh nonce.
export const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const config: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  // app/icons/[name]/route.ts reads these at run time from the engine package (GS-25).
  outputFileTracingIncludes: {
    '/icons/[name]': ['../../packages/engine/fingerprints/upstream/icons/*'],
  },
};

export default config;
