// Why: the one entry point for every server-side fetch of a stranger's URL (PLAN §9, CLAUDE.md).
export { type NormalizeErrorCode, SafeFetchError, type SafeFetchErrorCode } from './errors.ts';
export { type SafeFetchOptions, type SafeFetchResponse, safeFetch } from './fetch.ts';
export { type NormalizeResult, normalizeTarget } from './normalize.ts';
export {
  isPublicAddress,
  type ResolveOptions,
  type Resolver,
  resolvePublic,
  systemResolver,
} from './resolve.ts';
