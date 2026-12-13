// Section H: the page's security headers, graded A–F (PLAN §8 row H).
//
// Rubric (100 points):
//   Strict-Transport-Security  25  max-age ≥ 180 days; 10 if shorter
//   Content-Security-Policy    25  no 'unsafe-inline' in script-src (unless a nonce/hash makes
//                                  browsers ignore it); 10 for a weaker CSP
//   Framing protection         15  X-Frame-Options DENY/SAMEORIGIN, or CSP frame-ancestors
//   X-Content-Type-Options     15  nosniff
//   Referrer-Policy            10  any value except unsafe-url
//   Permissions-Policy         10  present
// Grade: A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 45, E ≥ 25, F below.

export type HeaderCheck = {
  header: string;
  points: number;
  max: number;
  value?: string;
  note: string;
};
export type SecurityHeaders = {
  grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  score: number;
  checks: HeaderCheck[];
};

const HALF_YEAR = 15_552_000;

export function gradeFor(score: number): SecurityHeaders['grade'] {
  return score >= 90
    ? 'A'
    : score >= 75
      ? 'B'
      : score >= 60
        ? 'C'
        : score >= 45
          ? 'D'
          : score >= 25
            ? 'E'
            : 'F';
}

/** `headers`: the main response's headers, names lowercased (as in Signals.headers). */
export function buildSecurityHeaders(headers: Record<string, string>): SecurityHeaders {
  const checks: HeaderCheck[] = [];
  const check = (header: string, max: number, points: number, note: string) => {
    const value = headers[header];
    checks.push(
      value === undefined ? { header, points, max, note } : { header, points, max, value, note },
    );
  };

  const hsts = headers['strict-transport-security'];
  const maxAge = Number(hsts?.match(/max-age\s*=\s*"?(\d+)/i)?.[1] ?? -1);
  check(
    'strict-transport-security',
    25,
    maxAge >= HALF_YEAR ? 25 : maxAge > 0 ? 10 : 0,
    maxAge >= HALF_YEAR
      ? 'HTTPS is enforced'
      : maxAge > 0
        ? 'max-age is under 180 days'
        : 'missing: browsers may use plain HTTP',
  );

  const csp = headers['content-security-policy'];
  const script =
    csp?.match(/(?:^|;)\s*script-src([^;]*)/i)?.[1] ??
    csp?.match(/(?:^|;)\s*default-src([^;]*)/i)?.[1] ??
    '';
  const inlineAllowed =
    /'unsafe-inline'/i.test(script) && !/'(nonce-|sha(256|384|512)-)/i.test(script);
  const strong = csp !== undefined && /script-src|default-src/i.test(csp) && !inlineAllowed;
  check(
    'content-security-policy',
    25,
    strong ? 25 : csp ? 10 : 0,
    strong
      ? 'limits where scripts come from'
      : csp
        ? 'weak: allows inline scripts or sets no script source'
        : 'missing: no limit on injected scripts',
  );

  const xfo = headers['x-frame-options'];
  const framed =
    /^(deny|sameorigin)$/i.test(xfo?.trim() ?? '') || /frame-ancestors/i.test(csp ?? '');
  check(
    'x-frame-options',
    15,
    framed ? 15 : 0,
    framed ? 'cannot be framed by other sites' : 'missing: clickjacking possible',
  );

  const nosniff = headers['x-content-type-options']?.trim().toLowerCase() === 'nosniff';
  check(
    'x-content-type-options',
    15,
    nosniff ? 15 : 0,
    nosniff ? 'no MIME sniffing' : 'missing nosniff',
  );

  const ref = headers['referrer-policy'];
  const refOk = ref !== undefined && !/unsafe-url/i.test(ref);
  check(
    'referrer-policy',
    10,
    refOk ? 10 : 0,
    refOk ? 'limits what URLs leak to other sites' : ref ? 'unsafe-url leaks full URLs' : 'missing',
  );

  const perm = headers['permissions-policy'];
  check(
    'permissions-policy',
    10,
    perm ? 10 : 0,
    perm ? 'limits powerful browser features' : 'missing',
  );

  const score = checks.reduce((n, c) => n + c.points, 0);
  return { grade: gradeFor(score), score, checks };
}
