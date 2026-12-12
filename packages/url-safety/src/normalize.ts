// Why: layer 1 of the SSRF guard (PLAN §9). Strangers type the URLs we fetch, so turn the input
// into one canonical http(s) URL and reject hosts that are obviously internal before any DNS lookup.
import ipaddr from 'ipaddr.js';
import type { NormalizeErrorCode } from './errors.ts';

export type NormalizeResult =
  | { ok: true; url: URL; hostname: string }
  | { ok: false; code: NormalizeErrorCode; message: string };

const BLOCKED_TLDS = new Set(['localhost', 'local', 'internal']);

const fail = (code: NormalizeErrorCode, message: string): NormalizeResult => ({
  ok: false,
  code,
  message,
});

export function normalizeTarget(input: string): NormalizeResult {
  const trimmed = input.trim();
  // WHATWG URL lowercases and punycodes the host, and rewrites IPv4 tricks (127.1, 0x7f000001,
  // 2130706433, 0177.0.0.1) to a dotted quad, so all checks below run on the parsed form.
  const url = URL.parse(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  if (!url) return fail('invalid_url', 'This is not a valid URL.');
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return fail('unsupported_scheme', 'Only http and https URLs can be scanned.');
  }
  // URL drops default ports, so '' means 80 for http and 443 for https.
  if (url.port !== '' && url.port !== '80' && url.port !== '443') {
    return fail('blocked_port', 'Only ports 80 and 443 can be scanned.');
  }
  url.username = '';
  url.password = '';

  const hostname = url.hostname.replace(/\.$/, '');
  if (hostname.startsWith('[') || ipaddr.isValid(hostname)) {
    return fail('ip_literal', 'Enter a domain name, not an IP address.');
  }
  const labels = hostname.split('.');
  if (labels.length < 2 || labels.includes('') || BLOCKED_TLDS.has(labels.at(-1) ?? '')) {
    return fail('blocked_host', 'This host is not a public domain.');
  }
  url.hostname = hostname;
  return { ok: true, url, hostname };
}
