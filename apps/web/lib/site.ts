import { normalizeTarget } from '@glimstack/url-safety';

// The free Vercel address (D-078). If a custom domain is added later, this is the only place to change it.
export const SITE_URL = 'https://glimstack.vercel.app';

export const REPO_URL = 'https://github.com/thecallmeBilalAshiq/Glimstack';
export const RELEASE_URL = `${REPO_URL}/releases/latest`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const BOT_USER_AGENT = `GlimstackBot/1.0 (+${SITE_URL}/bot)`;

/** A page's `[domain]` segment as a canonical hostname, or null. Next hands pages the segment still
 * percent-encoded (`example.com:443` arrives as `example.com%3A443`), so decode before normalizing. */
export function hostOf(segment: string): string | null {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    // a malformed escape: normalize the raw segment, which then fails
  }
  const target = normalizeTarget(s);
  return target.ok ? target.hostname : null;
}

/** The two developers, credited in the footer and on the home page. Photos live in public/team/. */
export const TEAM = [
  {
    name: 'Muhammad Bilal Ashiq',
    github: 'https://github.com/thecallmeBilalAshiq',
    linkedin: 'https://www.linkedin.com/in/bilal-ashiq/',
    portfolio: 'https://bilalashiq.vercel.app/',
    handle: 'thecallmeBilalAshiq',
    photo: '/team/bilal.jpg',
  },
  {
    name: 'Tayyaba Imtiaz',
    github: 'https://github.com/T-A-Y-Y-A-B-A',
    linkedin: 'https://www.linkedin.com/in/tayyaba-imtiaz-8b0b07256/',
    portfolio: 'https://tayyaba-imtiaz.vercel.app/',
    handle: 'T-A-Y-Y-A-B-A',
    photo: '/team/tayyaba.jpg',
  },
] as const;
