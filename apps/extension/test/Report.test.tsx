import { type Detection, groupByCategory } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Report, safeImageUrl, toText } from '../src/entrypoints/popup/Report.tsx';

afterEach(cleanup);

const detections: Detection[] = [
  {
    slug: 'google-analytics',
    name: 'Google Analytics',
    categories: ['Analytics'],
    confidence: 100,
    evidence: ['scriptSrc: "googletagmanager.com/gtag/js"'],
  },
  {
    slug: 'wordpress',
    name: 'WordPress',
    categories: ['CMS', 'Blogs'],
    version: '6.4.2',
    confidence: 100,
    icon: 'WordPress.svg',
    evidence: ['meta generator: "WordPress 6.4.2"', 'meta generator: "WordPress 6.4.2"'],
  },
  {
    slug: 'evil',
    name: 'Evil',
    categories: [],
    version: '<img src=x onerror=alert(1)>',
    confidence: 50,
    evidence: ['html: "<script>alert(1)</script>"'],
  },
];

function renderReport(headersOk = true) {
  const groups = groupByCategory(detections, defaultDb());
  return render(
    <Report
      url="https://blog.example/post"
      favIconUrl="javascript:alert(1)"
      groups={groups}
      detections={detections}
      headersOk={headersOk}
    />,
  );
}

describe('Report', () => {
  it('groups by category in priority order, then name; a tech in two categories shows in both', () => {
    renderReport();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Blogs', 'CMS', 'Analytics', 'Other']);
    const cms = screen.getByRole('region', { name: 'CMS' });
    expect(within(cms).getByRole('button', { name: /WordPress 6\.4\.2/ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /WordPress/ })).toHaveLength(2);
  });

  it('shows confidence only under 100, and page strings only as text', () => {
    const { container } = renderReport();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.queryByText('100%')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(container.querySelectorAll('img[src="x"], script')).toHaveLength(0);
    expect(container.querySelector('.favicon')).toBeNull(); // javascript: favicon dropped
  });

  it('toggles evidence on click, with aria-expanded', () => {
    renderReport();
    const btn = within(screen.getByRole('region', { name: 'CMS' })).getByRole('button', {
      name: /WordPress/,
    });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Evidence for WordPress' })).toBeNull();

    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('list', { name: 'Evidence for WordPress' });
    expect(btn.getAttribute('aria-controls')).toBe(list.id);
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'meta generator: "WordPress 6.4.2"', // duplicate evidence shown once
    ]);

    fireEvent.click(btn);
    expect(screen.queryByRole('list', { name: 'Evidence for WordPress' })).toBeNull();
  });

  it('links the full report for the host and notes missing headers', () => {
    renderReport(false);
    const link = screen.getByRole('link', { name: 'Full report →' });
    expect(link.getAttribute('href')).toBe('https://glimstack.com/site/blog.example');
    expect(screen.getByRole('note').textContent).toMatch(/header-based detections are skipped/);
  });

  it('shows the bundled icon, or the first letter when there is none', () => {
    const { container } = renderReport();
    expect(container.querySelector('img.icon')?.getAttribute('src')).toBe('/icons/WordPress.svg');
    expect([...container.querySelectorAll('.letter')].map((e) => e.textContent)).toContain('G');
  });
});

describe('toText', () => {
  it('lists categories and techs with version and weak confidence', () => {
    expect(toText('blog.example', groupByCategory(detections, defaultDb()))).toBe(
      [
        'blog.example: tech stack (Glimstack)',
        '',
        'Blogs',
        '- WordPress 6.4.2',
        '',
        'CMS',
        '- WordPress 6.4.2',
        '',
        'Analytics',
        '- Google Analytics',
        '',
        'Other',
        '- Evil <img src=x onerror=alert(1)> (50% sure)',
      ].join('\n'),
    );
  });
});

describe('safeImageUrl', () => {
  it('allows http(s) and data:image only', () => {
    expect(safeImageUrl('https://a.example/favicon.ico')).toBe('https://a.example/favicon.ico');
    expect(safeImageUrl('data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
    for (const bad of ['javascript:alert(1)', 'chrome://favicon/x', 'data:text/html,x', undefined])
      expect(safeImageUrl(bad)).toBeUndefined();
  });
});
