// The developer credit in the footer on every page, and the home "Built by" data it shares.
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { SiteFooter } from '../app/footer.tsx';

test('the footer credits both developers with links to their GitHub profiles', () => {
  const html = renderToString(<SiteFooter />).replaceAll('<!-- -->', '');
  expect(html).toContain(
    'Built by <a href="https://github.com/thecallmeBilalAshiq">Muhammad Bilal Ashiq</a> &amp; <a href="https://github.com/T-A-Y-Y-A-B-A">Tayyaba Imtiaz</a>',
  );
});
