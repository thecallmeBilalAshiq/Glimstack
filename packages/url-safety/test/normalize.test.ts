import { describe, expect, it } from 'vitest';
import { normalizeTarget } from '../src/index.ts';

describe('normalizeTarget rejects', () => {
  it.each([
    // PLAN §9 table and IPv4 encoding tricks (WHATWG URL rewrites them to a dotted quad first).
    ['http://127.1', 'ip_literal'],
    ['http://2130706433', 'ip_literal'],
    ['http://0x7f000001', 'ip_literal'],
    ['http://0177.0.0.1', 'ip_literal'],
    ['http://0', 'ip_literal'],
    ['http://169.254.169.254', 'ip_literal'],
    ['http://[::ffff:127.0.0.1]', 'ip_literal'],
    ['http://[::1]', 'ip_literal'],
    ['http://[fd00::1]', 'ip_literal'],
    ['8.8.8.8', 'ip_literal'],
    ['http://localhost', 'blocked_host'],
    ['http://app.localhost', 'blocked_host'],
    ['http://foo.local', 'blocked_host'],
    ['http://metadata.google.internal', 'blocked_host'],
    ['http://intranet', 'blocked_host'],
    ['intranet.', 'blocked_host'],
    ['ftp://example.com', 'unsupported_scheme'],
    ['file:///etc/passwd', 'unsupported_scheme'],
    ['http://example.com:8080', 'blocked_port'],
    ['localhost:5432', 'blocked_port'],
    ['javascript:alert(1)', 'invalid_url'],
    ['', 'invalid_url'],
  ])('%s → %s', (input, code) => {
    const result = normalizeTarget(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe(code);
  });
});

describe('normalizeTarget accepts', () => {
  it.each([
    ['example.com', 'https://example.com/', 'example.com'],
    ['  https://Example.COM/path?q=1  ', 'https://example.com/path?q=1', 'example.com'],
    ['bücher.de', 'https://xn--bcher-kva.de/', 'xn--bcher-kva.de'],
    ['http://user:pass@example.com', 'http://example.com/', 'example.com'],
    ['https://example.com.', 'https://example.com/', 'example.com'],
    ['http://example.com:80/', 'http://example.com/', 'example.com'],
    ['https://example.com:443', 'https://example.com/', 'example.com'],
  ])('%s → %s', (input, href, hostname) => {
    const result = normalizeTarget(input);
    expect(result).toMatchObject({ ok: true, hostname });
    if (result.ok) expect(result.url.href).toBe(href);
  });
});
