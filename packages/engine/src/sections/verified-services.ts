// Section F: SaaS a domain has proven it uses by publishing a verification token in DNS TXT
// (PLAN §8 row F). Our own token list first, then the engine's `dns` TXT fingerprints.
import type { Detection } from '../types.ts';
import TOKENS from './verification-tokens.json' with { type: 'json' };

export type VerifiedServices = { services: { name: string; record: string }[] };

/** SPF and DMARC name sending services (section E), not verified accounts. */
const NOT_A_TOKEN = /^v=(spf1|dmarc1)\b/i;

export function buildVerifiedServices(
  txt: readonly string[],
  detections: readonly Detection[],
): VerifiedServices {
  // Engine evidence reads `dns txt: "<matched text>"`; the matched text locates the record.
  const engine = detections.flatMap((d) =>
    d.evidence
      .map((e) => e.match(/^dns txt: "(.+)"$/)?.[1]?.toLowerCase())
      .filter((m): m is string => !!m)
      .map((m) => ({ name: d.name, m })),
  );
  const services: VerifiedServices['services'] = [];
  for (const record of new Set(txt)) {
    if (NOT_A_TOKEN.test(record)) continue;
    const lower = record.toLowerCase();
    const name =
      TOKENS.find((t) => lower.startsWith(t.prefix))?.service ??
      engine.find((e) => lower.includes(e.m))?.name;
    if (name) services.push({ name, record });
  }
  return { services: services.sort((a, b) => a.name.localeCompare(b.name)) };
}
