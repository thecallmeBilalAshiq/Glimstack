// Real Chromium; skipped where it isn't installed.
import { existsSync } from 'node:fs';
import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runAxe } from '../src/page/axe.ts';

describe.skipIf(!existsSync(chromium.executablePath()))('runAxe', () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });

  test('finds planted WCAG violations, even under a strict page CSP', async () => {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><head>
      <meta http-equiv="Content-Security-Policy" content="script-src 'none'">
      <title>t</title></head><body><main><img src="x.png"><img src="y.png">
      <input type="text"></main></body></html>`);
    const found = await runAxe(page);
    const byId = Object.fromEntries(found.map((v) => [v.id, v.nodes]));
    expect(byId['image-alt']).toBe(2);
    expect(byId.label).toBe(1);
    expect(byId['html-has-lang']).toBe(1);
    await page.close();
  });

  test('a clean page has no violations', async () => {
    const page = await browser.newPage();
    await page.setContent(
      '<!doctype html><html lang="en"><head><title>ok</title></head><body><main><h1>Hi</h1></main></body></html>',
    );
    expect(await runAxe(page)).toEqual([]);
    await page.close();
  });
});
