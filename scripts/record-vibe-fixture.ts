// Usage: node scripts/record-vibe-fixture.ts [name...]
// Records the vibe-score labelled set (GS-27): every site in packages/engine/test/vibe-fixtures/labels.json,
// or only the named ones, to <name>.signals.json. Fields are capped so 60 fixtures stay small (the
// scorer reads the head, the copy and script URLs, not whole bundles). Local only: no SSRF guard here.
import { readFileSync, writeFileSync } from 'node:fs';
import { getProbes, type Signals } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { chromium } from 'playwright';
import { collectPage } from '../apps/scanner/src/page/collect.ts';
import { maskSecrets } from './lib/mask-secrets.ts';

const dir = new URL('../packages/engine/test/vibe-fixtures/', import.meta.url);
const labels: { name: string; url: string }[] = JSON.parse(
  readFileSync(new URL('labels.json', dir), 'utf8'),
);
const wanted = process.argv.slice(2);
const todo = wanted.length ? labels.filter((l) => wanted.includes(l.name)) : labels;

/** Keeps what the vibe scorer reads; the head of the HTML holds the title, meta and favicon. */
function trim(s: Signals): Signals {
  return {
    ...s,
    html: s.html?.slice(0, 40_000),
    text: s.text?.slice(0, 10_000),
    css: s.css?.slice(0, 10_000),
    scripts: s.scripts?.slice(0, 10).map((x) => x.slice(0, 1_000)),
    scriptSrc: s.scriptSrc?.slice(0, 40),
  };
}

// Company data only (CLAUDE.md): a person's address becomes redacted@<domain>; the domain is company data.
const EMAIL = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})/g;
const noEmails = (_: string, v: unknown) =>
  typeof v === 'string' ? v.replace(EMAIL, 'redacted@$1') : v;

const browser = await chromium.launch();
const probes = getProbes(defaultDb());
try {
  // Four at a time: 60 sequential page loads take ~15 minutes.
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let l = queue.shift(); l; l = queue.shift()) {
        const page = await browser.newPage();
        try {
          const { signals, status } = await collectPage(page, l.url, probes);
          writeFileSync(
            new URL(`${l.name}.signals.json`, dir),
            maskSecrets(`${JSON.stringify(trim(signals), noEmails, 2)}\n`),
          );
          console.log(`saved ${l.name} (${status})`);
        } catch (e) {
          console.error(`FAILED ${l.name}: ${(e as Error).message.split('\n')[0]}`);
        } finally {
          await page.close();
        }
      }
    }),
  );
} finally {
  await browser.close();
}
