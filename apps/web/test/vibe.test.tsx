// Section Q, the vibe score (GS-28): D-013 wording, clues as the engine gave them, old reports, hostile data.
import { type Report, scoreVibe, VIBE_LINE } from '@glimstack/engine';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ReportView } from '../app/site/[domain]/report.tsx';
import { wrongScoreUrl } from '../app/site/[domain]/vibe.tsx';

const render = (el: ReactElement) => renderToString(el).replaceAll('<!-- -->', '');
const report = (sections: Report['sections']): Report => ({
  reportVersion: 1,
  url: 'https://demo.lovable.app/',
  engineVersion: '0.1.0',
  fingerprintsVersion: 'test',
  startedAt: '2026-12-14T10:00:00.000Z',
  finishedAt: '2026-12-14T10:00:09.000Z',
  sections,
});

test('shows "Vibe score N%", the D-013 line, the label, the builder and every clue', () => {
  const vibe = scoreVibe(
    { url: 'https://demo.lovable.app/', html: '<title>Vite + React + TS</title>' },
    [],
  );
  expect(vibe.clues.length).toBeGreaterThan(1);
  const html = render(
    <ReportView report={report({ Q: { status: 'ok', data: vibe } })} history={[]} />,
  );
  expect(html).toContain('<span class="sec-id">Q</span> Vibe score');
  expect(html).toContain(
    `<strong>Vibe score ${vibe.score}%</strong>: how strongly this site shows signs of AI-built code.`,
  );
  expect(VIBE_LINE).toBe('how strongly this site shows signs of AI-built code');
  expect(html).toContain(`${vibe.label}. Builder: Lovable`);
  for (const c of vibe.clues) expect(html).toContain(`<li>${c.what}</li>`);
  expect(html).toContain(`href="${wrongScoreUrl('demo.lovable.app').replaceAll('&', '&amp;')}"`);
  expect(wrongScoreUrl('demo.lovable.app')).toBe(
    'https://github.com/thecallmeBilalAshiq/Glimstack/issues/new?title=Wrong%20vibe%20score%3A%20demo.lovable.app',
  );
  expect(html).not.toMatch(/verdict/i); // the score describes; it never judges (PLAN §24)
});

test('a score with no clues says so', () => {
  const data = scoreVibe({ url: 'https://x.test/' }, []);
  const html = render(<ReportView report={report({ Q: { status: 'ok', data } })} history={[]} />);
  expect(html).toContain('Vibe score 0%');
  expect(html).toContain('No clear signs of AI-built code');
  expect(html).toContain('No clues found.');
});

test('older reports without Q, and odd stored shapes, say it was not measured', () => {
  const old = render(<ReportView report={report({})} history={[]} />);
  expect(old).toMatch(
    /Q<\/span> Vibe score<\/h2><p class="muted">Not collected in this scan\.<\/p>/,
  );
  const odd = render(
    <ReportView report={report({ Q: { status: 'ok', data: null } })} history={[]} />,
  );
  expect(odd).toContain('Not measured in this scan.');
});

test('clue text renders as text, never markup', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const data = { score: 10, label: evil, builder: evil, clues: [{ what: evil }, { what: {} }] };
  const html = render(<ReportView report={report({ Q: { status: 'ok', data } })} history={[]} />);
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
});
