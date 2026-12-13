// Accessibility checks for section S (GS-32, PLAN §26): axe-core run inside the scanned page.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from 'playwright';

export type A11y = { id: string; help: string; nodes: number };

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** WCAG 2 A/AA violations, one entry per rule. Injected through CDP, so the page's CSP can't block it. */
export async function runAxe(page: Page, timeoutMs = 8_000): Promise<A11y[]> {
  const run = async () => {
    await page.evaluate(AXE);
    return page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              ctx: Document,
              o: object,
            ) => Promise<{ violations: { id: string; help: string; nodes: unknown[] }[] }>;
          };
        }
      ).axe;
      const r = await axe.run(document, {
        resultTypes: ['violations'],
        runOnly: ['wcag2a', 'wcag2aa'],
      });
      return r.violations.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.length }));
    });
  };
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('accessibility check timed out')), timeoutMs);
  });
  try {
    return await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
