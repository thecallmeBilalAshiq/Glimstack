// Fixtures are committed to a public repo, and pages embed keys (even "public" ones trip GitHub push
// protection). Every token-shaped string keeps a short prefix and loses the rest (CLAUDE.md: never
// store raw secrets). Character classes exclude `"` and `\`, so masking JSON text keeps it valid.
// A token may follow a JSON escape (`\nAKIA…`), where \b sees no boundary. Private keys span lines, and
// `(?:[^"\\]|\\.)` keeps the match inside one JSON string.
const TOKEN =
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----(?:[^"\\]|\\.)*?-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----|(?:(?<=\\[nrtbf]|\\u[0-9a-fA-F]{4})|\b)(?:AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|(?:sk|pk|rk)_(?:live|test)_[0-9A-Za-z]{10,}|gh[pousr]_[0-9A-Za-z]{30,}|xox[abposr]-[0-9A-Za-z-]{10,}|(?:sk|pk|tk)\.eyJ[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+|eyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]+|SG\.[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,})/g;

export function maskSecrets(text: string): string {
  return text.replace(TOKEN, (t) => `${t.slice(0, 6)}…MASKED`);
}
