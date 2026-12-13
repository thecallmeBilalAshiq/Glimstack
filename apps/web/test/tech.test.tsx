// Technology and category pages, sitemap, robots and the icon route (GS-25). Pages run against real
// Postgres (see compose.yaml) and are skipped when DATABASE_URL is unset.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defaultDb } from '@glimstack/engine/fingerprints';
import postgres from 'postgres';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { freshDb } from '../../../scripts/lib/test-db.ts';
import CategoryPage, { generateMetadata as categoryMeta } from '../app/category/[slug]/page.tsx';
import { GET as icon } from '../app/icons/[name]/route.ts';
import robots from '../app/robots.ts';
import sitemap from '../app/sitemap.ts';
import TechnologyPage, { generateMetadata as techMeta } from '../app/technology/[slug]/page.tsx';
import { SITE_URL } from '../lib/site.ts';
import { categories, sitesUsing } from '../lib/tech.ts';

vi.mock('next/server', async (orig) => ({
  ...(await orig<object>()),
  connection: async () => {}, // the real one needs a Next request scope
}));

const adminUrl = process.env.DATABASE_URL;
const webDir = fileURLToPath(new URL('..', import.meta.url));
const iconDir = `${webDir}../../packages/engine/fingerprints/upstream/icons/`;
const getIcon = (name: string) =>
  icon(new Request(`http://localhost/icons/${encodeURIComponent(name)}`), {
    params: Promise.resolve({ name }),
  });
const render = async (el: Promise<ReactElement>) =>
  renderToString(await el).replaceAll('<!-- -->', '');
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

test('every category name slugifies to its own slug', () => {
  expect(categories().size).toBe(defaultDb().categories.size);
  expect(categories().get('cms')?.name).toBe('CMS');
});

describe('icon route', () => {
  beforeAll(() => {
    vi.spyOn(process, 'cwd').mockReturnValue(webDir); // Next runs from apps/web
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  test('serves a listed SVG with a CSP that stops scripts, and long caching', async () => {
    const res = await getIcon('WordPress.svg');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('public, max-age=2592000');
    expect(await res.text()).toContain('<svg');
  });

  test('serves PNGs as image/png', async () => {
    const png = defaultDb().technologies.find(
      (t) => t.icon?.endsWith('.png') && existsSync(iconDir + t.icon),
    )?.icon;
    const res = await getIcon(png ?? '');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
  });

  test.each([
    '../../../package.json',
    '..%2F..%2Fpackage.json',
    '/etc/passwd',
    'nope.svg',
    'SOURCE.md',
    '',
  ])('404 for %j: not a listed icon', async (name) => {
    expect((await getIcon(name)).status).toBe(404);
  });

  test('404 for an icon the fingerprints list but upstream ships no file for (D-022)', async () => {
    const missing = defaultDb().technologies.find(
      (t) => t.icon && /\.(svg|png)$/.test(t.icon) && !existsSync(iconDir + t.icon),
    )?.icon;
    expect(missing).toBeDefined();
    expect((await getIcon(missing ?? '')).status).toBe(404);
  });
});

test('robots.txt allows all but the API and points at the sitemap', () => {
  expect(robots()).toEqual({
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  });
});

describe.skipIf(!adminUrl)('technology and category pages, sitemap (real Postgres)', () => {
  let db: Awaited<ReturnType<typeof freshDb>>;
  let sql: postgres.Sql;
  const evil = '<script>alert(1)</script>.example';

  beforeAll(async () => {
    db = await freshDb(adminUrl ?? '');
    sql = postgres(db.url, { max: 2, onnotice: () => {} });
    vi.stubEnv('DATABASE_URL', db.url); // lib/db.ts opens its pool on first use, after this
    const hosts = ['a.example', 'b.example', 'gone.example', evil];
    const ids = new Map<string, unknown>();
    for (const h of hosts) {
      const [d] = await sql`insert into domains (hostname) values (${h}) returning id`;
      ids.set(h, d?.id);
    }
    const row = (host: string, tech: string, seen: string, removed: string | null = null) =>
      sql`insert into domain_technologies (domain_id, technology, first_seen, last_seen, removed_at)
          values (${ids.get(host) as number}, ${tech}, ${seen}, ${seen}, ${removed})`;
    await row('a.example', 'wordpress', '2026-12-01');
    await row('b.example', 'wordpress', '2026-12-10');
    await row(evil, 'wordpress', '2026-12-05');
    await row('a.example', 'nginx', '2026-12-01');
    await row('gone.example', 'wordpress', '2026-11-01', '2026-11-20'); // removed: not "using" now
    await row('gone.example', 'no-such-tech', '2026-12-11'); // unknown slug: no tech page
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await sql?.end();
    await db?.drop();
  });

  test('sitesUsing counts current sites only, newest first', async () => {
    const { total, sites } = await sitesUsing(sql, 'wordpress');
    expect(total).toBe(3);
    expect(sites.map((s) => s.hostname)).toEqual(['b.example', evil, 'a.example']);
    expect(await sitesUsing(sql, 'wordpress', 1)).toMatchObject({ total: 3, sites: [{}] });
  });

  test('technology page lists the sites, escaped, with links to their reports', async () => {
    const html = await render(TechnologyPage(params('wordpress')));
    expect(html).toContain('<h1 class="tech-title"><img src="/icons/WordPress.svg"');
    expect(html).toContain('3 sites.');
    expect(html).toContain('href="/site/b.example"');
    expect(html).toContain('href="/category/cms"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;.example');
    expect(html).toContain(`href="/site/${encodeURIComponent(evil)}"`);
    expect(html).not.toContain('gone.example');
    expect(await techMeta(params('wordpress'))).toMatchObject({
      title: 'Websites using WordPress',
      alternates: { canonical: '/technology/wordpress' },
    });
    expect(await techMeta(params('wordpress'))).not.toHaveProperty('robots');
  });

  test('a technology no site uses is noindex; an unknown slug is a 404', async () => {
    expect(await techMeta(params('joomla'))).toMatchObject({ robots: { index: false } });
    expect(await render(TechnologyPage(params('joomla')))).toContain(
      'No scanned site uses Joomla yet.',
    );
    await expect(TechnologyPage(params('no-such-tech'))).rejects.toThrow();
    expect(await techMeta(params('no-such-tech'))).toEqual({});
  });

  test('category page ranks technologies by sites using them; unused categories are noindex', async () => {
    const html = await render(CategoryPage(params('cms')));
    expect(html).toContain('<h1>CMS</h1>');
    expect(html).toMatch(
      /^.*?href="\/technology\/wordpress">WordPress<\/a> <span class="muted">3 sites/s,
    );
    expect(html.indexOf('/technology/wordpress')).toBeLessThan(html.indexOf('/technology/joomla'));
    expect(await categoryMeta(params('cms'))).not.toHaveProperty('robots');
    expect(await categoryMeta(params('wikis'))).toMatchObject({ robots: { index: false } });
    await expect(CategoryPage(params('nope'))).rejects.toThrow();
  });

  test('sitemap lists static pages, used technologies and categories, and sites with a stack', async () => {
    const urls = (await sitemap()).map((e) => e.url.replace(SITE_URL, ''));
    for (const u of [
      '',
      '/extension',
      '/technology/wordpress',
      '/technology/nginx',
      '/category/cms',
    ])
      expect(urls).toContain(u);
    expect(urls).not.toContain('/technology/joomla');
    expect(urls).not.toContain('/technology/no-such-tech');
    expect(urls).not.toContain('/category/wikis');
    // gone.example still has a (unknown) current technology row, so its report has content.
    expect(urls.filter((u) => u.startsWith('/site/'))).toEqual([
      '/site/gone.example',
      '/site/b.example',
      `/site/${encodeURIComponent(evil)}`,
      '/site/a.example',
    ]);
    expect(urls).toHaveLength(new Set(urls).size);
  });
});
