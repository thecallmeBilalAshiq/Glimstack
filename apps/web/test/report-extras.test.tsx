// Sections F, J, L, N, S render (GS-26, GS-32), and hostile values stay inert text.
import type { Report } from '@glimstack/engine';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { ReportView } from '../app/site/[domain]/report.tsx';

const render = (el: ReactElement) => renderToString(el).replaceAll('<!-- -->', '');
const report = (sections: Report['sections']): Report => ({
  reportVersion: 1,
  url: 'https://example.com/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '2026-12-13T10:00:00.000Z',
  finishedAt: '2026-12-13T10:00:09.000Z',
  sections,
});
const ok = (data: unknown) => ({ status: 'ok' as const, data });

describe('report sections F, J, L, N, S', () => {
  const html = render(
    <ReportView
      history={[]}
      report={report({
        F: ok({
          services: [
            { name: 'Google Search Console', record: 'google-site-verification=<b>x</b>' },
          ],
        }),
        J: ok({
          loadMs: 2400,
          bytes: 512_000,
          requests: 40,
          thirdPartyRequests: 10,
          thirdPartyShare: 0.25,
          redirects: 1,
          vitals: {
            score: 72,
            field: null,
            lab: {
              lcp: { value: 3100, rating: 'needs improvement' },
              cls: { value: 0.02, rating: 'good' },
            },
          },
        }),
        L: ok({
          owners: [{ owner: 'Google', hosts: ['www.googletagmanager.com', 'fonts.gstatic.com'] }],
          hosts: 2,
        }),
        N: ok({
          social: [
            { network: 'X', url: 'https://x.com/example' },
            { network: 'X', url: 'javascript:alert(1)' },
          ],
          emails: ['info@example.com'],
          phones: ['+15550000000'],
        }),
        S: ok({
          errors: [
            {
              type: 'js-error',
              title: '1 JavaScript error on load',
              count: 1,
              items: ['<img src=x onerror=alert(2)>', '<img src=x onerror=alert(2)>'],
              tip: 'Open the browser console.',
            },
          ],
          linksChecked: 12,
        }),
      })}
    />,
  );

  test('each section shows its data', () => {
    expect(html).toContain('Google Search Console');
    expect(html).toContain('PageSpeed performance score: 72/100');
    expect(html).toContain('3.1 s (needs improvement)');
    expect(html).toContain('Google has no real-user data');
    expect(html).toContain('<strong>Google</strong>: www.googletagmanager.com, fonts.gstatic.com');
    expect(html).toContain('<a href="https://x.com/example"');
    expect(html).toContain('info@example.com');
    expect(html).toContain('1 JavaScript error on load');
    expect(html).toContain('12 links checked');
  });

  test('hostile values are text: no markup, no javascript:, mailto: or tel: links', () => {
    expect(html).not.toContain('<b>x</b>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;');
    expect(html).not.toMatch(/href="(javascript|mailto|tel):/i);
  });

  test('old or partial shapes render without crashing', () => {
    const partial = render(
      <ReportView
        history={[]}
        report={report({ F: ok(null), J: ok({ loadMs: null }), L: ok({}), N: ok('x'), S: ok({}) })}
      />,
    );
    expect(partial).toContain('No verification records in DNS.');
    expect(partial).toContain('Not measured in this scan.');
    expect(partial).toContain('The page contacted no outside hosts.');
    expect(partial).toContain('No social profiles');
    expect(partial).toContain('No common errors found.');
  });
});

test('unanswered DNS questions show as unknown, never as a missing SPF or DMARC (GS-36)', () => {
  const html = render(
    <ReportView
      history={[]}
      report={report({
        D: ok({
          a: ['93.184.215.14'],
          txt: [],
          unanswered: ['TXT example.com', 'TXT _dmarc.example.com'],
        }),
        E: ok({ provider: null, spf: null, dmarc: null, unknown: ['SPF', 'DMARC'] }),
      })}
    />,
  );
  expect(html).toContain('<dt>No answer from DNS</dt>');
  expect(html).toContain('TXT _dmarc.example.com');
  expect(html).toContain('<dt>SPF</dt><dd>unknown (DNS did not answer)</dd>');
  expect(html).toContain('<dt>DMARC policy</dt><dd>unknown (DNS did not answer)</dd>');
  expect(html).not.toContain('can be spoofed'); // no verdict on an unanswered question
  const answered = render(
    <ReportView history={[]} report={report({ E: ok({ spf: null, dmarc: null, unknown: [] }) })} />,
  );
  expect(answered).toContain('<dt>SPF</dt><dd><span class="muted">none</span></dd>');
});
