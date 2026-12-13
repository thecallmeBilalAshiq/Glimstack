// Section C: CDN and WAF in front of the site (PLAN §8 row C), from engine detections plus the
// hostname's CNAME chain (a CDN often shows only there).
import type { Detection } from '../types.ts';

const CNAME_CDNS: [string, string][] = [
  ['cloudfront.net', 'Amazon CloudFront'],
  ['fastly.net', 'Fastly'],
  ['fastlylb.net', 'Fastly'],
  ['akamaiedge.net', 'Akamai'],
  ['akamaized.net', 'Akamai'],
  ['edgekey.net', 'Akamai'],
  ['edgesuite.net', 'Akamai'],
  ['cdn.cloudflare.net', 'Cloudflare'],
  ['azureedge.net', 'Azure CDN'],
  ['azurefd.net', 'Azure Front Door'],
  ['b-cdn.net', 'Bunny CDN'],
  ['cdn77.org', 'CDN77'],
  ['vercel-dns.com', 'Vercel'],
  ['netlify.app', 'Netlify'],
  ['github.io', 'GitHub Pages'],
  ['incapdns.net', 'Imperva'],
  ['sucuri.net', 'Sucuri'],
];
/** Security-category technologies that filter traffic (rather than e.g. a CAPTCHA widget). */
const WAF =
  /cloudflare|imperva|incapsula|sucuri|akamai|aws waf|azure front door|f5|barracuda|fortiweb|wordfence|datadome|perimeterx|human|kasada|reblaze|stackpath/i;

export type Cdn = { cdn: string[]; waf: string[]; evidence: string[] };

export function buildCdn(detections: readonly Detection[], cnames: readonly string[]): Cdn {
  const cdn = new Set<string>();
  const evidence: string[] = [];
  for (const d of detections)
    if (d.categories.includes('CDN')) {
      cdn.add(d.name);
      evidence.push(`${d.name}: ${d.evidence[0] ?? 'detected'}`);
    }
  for (const c of cnames) {
    const hit = CNAME_CDNS.find(([suffix]) => c === suffix || c.endsWith(`.${suffix}`));
    if (hit) {
      cdn.add(hit[1]);
      evidence.push(`${hit[1]}: CNAME ${c}`);
    }
  }
  const waf = detections
    .filter((d) => d.categories.includes('Security') && WAF.test(d.name))
    .map((d) => d.name);
  return { cdn: [...cdn].sort(), waf: [...new Set(waf)].sort(), evidence };
}
