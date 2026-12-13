import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import config from '../next.config.ts';
import { proxy } from '../proxy.ts';

const cspOf = () =>
  proxy(new NextRequest('https://glimstack.test/')).headers.get('content-security-policy') ?? '';

describe('security headers', () => {
  it('sends every static header on all routes, without X-Powered-By', async () => {
    expect(config.poweredByHeader).toBe(false);
    const rules = (await config.headers?.()) ?? [];
    const all = rules.find((r) => r.source === '/:path*');
    const headers = Object.fromEntries((all?.headers ?? []).map((h) => [h.key, h.value]));
    expect(headers).toMatchObject({
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    for (const feature of ['camera=()', 'microphone=()', 'geolocation=()']) {
      expect(headers['Permissions-Policy']).toContain(feature);
    }
  });

  it('sets a strict CSP with a fresh nonce per request', () => {
    const csp = cspOf();
    expect(csp).toMatch(/script-src 'self' 'nonce-[\w+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('frame-src https://challenges.cloudflare.com;'); // Turnstile widget only
    expect(csp).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('unsafe-inline');
    expect(cspOf()).not.toBe(csp);
  });

  it('passes the CSP to rendering so Next.js can stamp the nonce on its scripts', () => {
    const res = proxy(new NextRequest('https://glimstack.test/'));
    expect(res.headers.get('x-middleware-request-content-security-policy')).toBe(
      res.headers.get('content-security-policy'),
    );
  });
});
