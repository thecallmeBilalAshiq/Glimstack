// security.txt contacts for section R (GS-31): who to tell when critical details are withheld.
import type { Security } from '@glimstack/engine';
import type { SafeFetchResponse } from '@glimstack/url-safety';
import { describe, expect, test } from 'vitest';
import type { Fetcher } from '../src/osv.ts';
import { securityCheck, securityContacts } from '../src/security.ts';

const res = (url: string, body: string, status = 200): SafeFetchResponse => ({
  url,
  status,
  headers: {},
  body: new TextEncoder().encode(body),
  redirects: [],
});

describe('securityContacts', () => {
  test('keeps mailto and http(s) Contact lines, drops phones and junk, dedupes, caps at 3', () => {
    const txt = [
      '-----BEGIN PGP SIGNED MESSAGE-----',
      '# Contact: mailto:commented@example.com',
      'Contact: mailto:security@example.com',
      'contact:https://example.com/report ',
      'Contact: tel:+1-201-555-0123',
      'Contact: javascript:alert(1)',
      'Contact: mailto:security@example.com',
      'Expires: 2027-01-01T00:00:00.000Z',
      'Contact: https://hackerone.com/example',
      'Contact: https://fourth.example.com/',
      `Contact: https://example.com/${'x'.repeat(300)}`,
    ].join('\r\n');
    expect(securityContacts(txt)).toEqual([
      'mailto:security@example.com',
      'https://example.com/report',
      'https://hackerone.com/example',
    ]);
    expect(securityContacts('<html>Contact: us</html>')).toEqual([]);
  });

  test('mailto: only for role mailboxes, never a person (CLAUDE.md, D-062)', () => {
    const txt = [
      'Contact: mailto:jane.doe@example.com',
      'Contact: mailto:psirt+web@example.com',
      'Contact: mailto:abuse@parent-company.example',
    ].join('\n');
    expect(securityContacts(txt)).toEqual([
      'mailto:psirt+web@example.com',
      'mailto:abuse@parent-company.example',
    ]);
  });

  const run = (fetcher: Fetcher) =>
    securityCheck(fetcher)(
      'https://example.com/',
      { url: 'https://example.com/', headers: {}, html: '' },
      { A: { status: 'ok', data: [] } },
    );

  test('the scan stores contacts from /.well-known/security.txt, and none when it is missing', async () => {
    const calls: string[] = [];
    const r = await run(async (url) => {
      calls.push(url);
      return url === 'https://example.com/.well-known/security.txt'
        ? res(url, 'Contact: mailto:security@example.com\n')
        : res(url, 'not found', 404);
    });
    expect(calls).toContain('https://example.com/.well-known/security.txt');
    expect((r.status === 'ok' && (r.data as Security).contacts) || null).toEqual([
      'mailto:security@example.com',
    ]);

    const none = await run(async (url) => res(url, 'Contact: mailto:x@example.com', 404));
    expect(none.status === 'ok' && 'contacts' in (none.data as Security)).toBe(false);
    const down = await run(async () => {
      throw new Error('offline');
    });
    expect(down.status).toBe('ok');
  });
});
