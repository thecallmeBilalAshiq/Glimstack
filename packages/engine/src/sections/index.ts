// Pure report-section builders (D-008). The scanner runs them after detect(); web renders their output.
export {
  type A11yViolation,
  type CommonError,
  type ErrorType,
  findErrors,
  robotsBlocksAll,
} from '../analyzers/errors.ts';
export { buildCdn, type Cdn } from './cdn.ts';
export { buildContact, type Contact } from './contact.ts';
export {
  buildPerformance,
  type PageTimings,
  type Performance,
  rate,
  type Vitals,
} from './performance.ts';
export { buildPrivacy, type Privacy } from './privacy.ts';
export {
  buildSecurityHeaders,
  gradeFor,
  type HeaderCheck,
  type SecurityHeaders,
} from './security-headers.ts';
export { buildSeo, type Seo, type Sitemap } from './seo.ts';
export { buildThirdParties, siteOf, type ThirdParties } from './third-parties.ts';
export { buildVerifiedServices, type VerifiedServices } from './verified-services.ts';
