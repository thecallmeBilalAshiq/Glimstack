// Why: callers (scanner, web API) need to tell "blocked by the SSRF guard" apart from "site is down"
// without parsing messages, so every failure carries a stable code.

export type NormalizeErrorCode =
  | 'invalid_url'
  | 'unsupported_scheme'
  | 'blocked_port'
  | 'ip_literal'
  | 'blocked_host';

export type SafeFetchErrorCode =
  | NormalizeErrorCode
  | 'dns_failed'
  | 'private_address'
  | 'too_many_redirects'
  | 'too_large'
  | 'timeout'
  | 'network_error';

export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;

  constructor(code: SafeFetchErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SafeFetchError';
    this.code = code;
  }
}
