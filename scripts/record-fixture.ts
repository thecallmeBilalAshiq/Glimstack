// Usage: pnpm fixture:record <url> <name>
// Saves packages/engine/test/fixtures/<name>.signals.json. Then run `pnpm test:fixtures --update`
// to write <name>.expected.json, and review that diff by hand. Local only: no SSRF guard here.
import { writeFileSync } from 'node:fs';
import { getProbes } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { chromium } from 'playwright';
import { collectPage } from '../apps/scanner/src/page/collect.ts';
import { maskSecrets } from './lib/mask-secrets.ts';

const [url, name] = process.argv.slice(2);
if (!url || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error('usage: pnpm fixture:record <url> <name>   (name: a-z, 0-9, -)');
  process.exit(1);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const { signals } = await collectPage(page, url, getProbes(defaultDb()));
  // Golden detections don't use these, and links can hold personal mailto: addresses (CLAUDE.md).
  delete signals.links;
  delete signals.consoleErrors;
  delete signals.failedRequests;
  const file = new URL(`../packages/engine/test/fixtures/${name}.signals.json`, import.meta.url);
  writeFileSync(file, maskSecrets(`${JSON.stringify(signals, null, 2)}\n`));
  console.log(`saved ${file.pathname}`);
} finally {
  await browser.close();
}
