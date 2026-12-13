// Sections F, L, N and S, built after detection (GS-26, GS-32). F needs the DNS records; L, N and S
// need the page, so they pass a blocked or failed page's status on, like pageSections does.
import type { Detection, Section, Signals } from '@glimstack/engine';
import {
  buildContact,
  buildThirdParties,
  buildVerifiedServices,
  findErrors,
  type Seo,
} from '@glimstack/engine/sections';
import { checkLinks } from './page/links.ts';
import type { Facts, Sections } from './runner.ts';

const ok = <T>(data: T): Section => ({ status: 'ok', data });

export async function extraSections(
  url: string,
  sections: Sections,
  signals: Partial<Signals>,
  facts: Partial<Facts>,
  check: typeof checkLinks = checkLinks,
): Promise<Sections> {
  const { A, D, I } = sections;
  const detections = A?.status === 'ok' ? (A.data as Detection[]) : [];
  const out: Sections = {};
  if (D)
    out.F = D.status === 'ok' ? ok(buildVerifiedServices(signals.dns?.txt ?? [], detections)) : D;
  if (!A) return out;
  if (A.status !== 'ok') return { ...out, L: A, N: A, S: A };
  const page = signals.url ?? url;
  const links = await check(page, signals.links ?? []);
  return {
    ...out,
    L: ok(buildThirdParties(page, signals.xhr ?? [])),
    N: ok(buildContact(page, signals.links ?? [])),
    S: ok({
      errors: findErrors({
        signals,
        detections,
        timings: facts.timings ?? null,
        seo: I?.status === 'ok' ? (I.data as Seo) : null,
        brokenLinks: links.broken,
        linksChecked: links.checked,
        ...(facts.a11y ? { a11y: facts.a11y } : {}),
      }),
      linksChecked: links.checked,
      a11yChecked: facts.a11y !== undefined,
    }),
  };
}
