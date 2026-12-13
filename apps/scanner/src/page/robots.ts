// The /bot page promises that `User-agent: GlimstackBot` + `Disallow` rules are obeyed. Only our own
// group counts: `*` rules are for crawlers, and we fetch one page because a person asked for it.

/** True when robots.txt has a GlimstackBot group whose longest matching rule for `path` is a Disallow. */
export function robotsBlocks(robots: string, path = '/'): boolean {
  let best = { length: -1, allow: true };
  let inGroup = false;
  let sawRule = false; // a user-agent line after rules starts a new group
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (sawRule) inGroup = false;
      sawRule = false;
      if (value.toLowerCase() === 'glimstackbot') inGroup = true;
    } else if (key === 'allow' || key === 'disallow') {
      sawRule = true;
      // shortcut: `*` and `$` wildcards are cut off, so `/*.php` matches only "/"-prefixed paths
      // literally; fine for the whole-site rules /bot documents, upgrade if owners need patterns.
      const rule = value.replace(/[*$].*$/, '');
      if (!inGroup || (key === 'disallow' && value === '') || !path.startsWith(rule)) continue;
      if (rule.length > best.length || (rule.length === best.length && key === 'allow'))
        best = { length: rule.length, allow: key === 'allow' };
    }
  }
  return !best.allow;
}
