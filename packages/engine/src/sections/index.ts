// Pure report-section builders (D-008). The scanner runs them after detect(); web renders their output.
export { buildCdn, type Cdn } from './cdn.ts';
export { buildPerformance, type PageTimings, type Performance } from './performance.ts';
export { buildPrivacy, type Privacy } from './privacy.ts';
export {
  buildSecurityHeaders,
  gradeFor,
  type HeaderCheck,
  type SecurityHeaders,
} from './security-headers.ts';
export { buildSeo, type Seo, type Sitemap } from './seo.ts';
