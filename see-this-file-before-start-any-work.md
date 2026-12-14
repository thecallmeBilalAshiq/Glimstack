# Work queue: read this before starting any work

This file lists all Glimstack work as small cards, in build order. **One card = one branch = one pull request.**

**Card IDs are `GS-NN`** (GS = Glimstack). They are not pull request numbers: a real pull request is written `PR #53`, and an issue `#12`.
- The rules for doing a card are in `CLAUDE.md` (Workflow).
- Spec details are in `PLAN.md`. Each card cites the sections it needs as §N.
- What is already built is recorded in `REARCHITECT-PLAN.md`.

## How to use it

Tell your agent (Claude Code, Codex, Cursor and others):

> Read CLAUDE.md, then do **GS-04** from see-this-file-before-start-any-work.md.

or just: **"do the next card"**.

- **Next card:** the first `todo` card whose `Depends on` cards are all `done`.
- **Parallel work:** cards that don't depend on each other can run at the same time in separate branches. For example, once GS-01 is done, GS-03, GS-08, GS-12, GS-13 and GS-20 can all start.
- **Status:** `todo` → `in progress` → `in review` → `done`. The agent updates the status in its own PR.
- **New work found mid-PR:** add a new card (for example GS-05a) instead of making the current PR bigger.
- **👤 = human task:** accounts, payments, DNS, decisions and release tags. Agents list these and stop.
- **Tickets:** every card and 👤 task is a GitHub issue titled `[GS-NN] …` or `[H-N] …`, tracked on the [project board](https://github.com/users/thecallmeBilalAshiq/projects/7) with milestones Day 1 and Day 2. A card's PR description says `Closes #<issue>`.

---

## Status board

| Card | Title | Branch | Depends on | Status | Issue |
|---|---|---|---|---|---|
| **Phase 0: Setup** | | | | | |
| GS-00 | Docs and agent setup | `docs/agent-setup` | — | done | [PR #1](https://github.com/thecallmeBilalAshiq/Glimstack/pull/1) |
| GS-01 | Monorepo skeleton | `chore/monorepo` | GS-00 | done | [#12](https://github.com/thecallmeBilalAshiq/Glimstack/issues/12) |
| GS-02 | CI and repo guardrails | `chore/ci` | GS-01 | in review | [#13](https://github.com/thecallmeBilalAshiq/Glimstack/issues/13) |
| **Phase 1: Detection engine** | | | | | |
| GS-03 | Fingerprint updater | `feat/fingerprints` | GS-01 | done | [#14](https://github.com/thecallmeBilalAshiq/Glimstack/issues/14) |
| GS-04 | Engine types and pattern parser | `feat/engine-patterns` | GS-03 | done | [#15](https://github.com/thecallmeBilalAshiq/Glimstack/issues/15) |
| GS-05 | Matchers and `getProbes` | `feat/engine-match` | GS-04 | done | [#16](https://github.com/thecallmeBilalAshiq/Glimstack/issues/16) |
| GS-06 | Resolver and `detect()` | `feat/engine-resolve` | GS-05 | done | [#17](https://github.com/thecallmeBilalAshiq/Glimstack/issues/17) |
| GS-07 | Fixture recorder and golden tests | `test/engine-fixtures` | GS-06 | done | [#18](https://github.com/thecallmeBilalAshiq/Glimstack/issues/18) |
| **Phase 2: Extension** | | | | | |
| GS-08 | Extension scaffold | `feat/extension-scaffold` | GS-01 | in review | [#19](https://github.com/thecallmeBilalAshiq/Glimstack/issues/19) |
| GS-09 | Extension collectors and detection | `feat/extension-collect` | GS-06, GS-08 | done | [#20](https://github.com/thecallmeBilalAshiq/Glimstack/issues/20) |
| GS-10 | Popup UI | `feat/extension-popup` | GS-09 | in review | [#21](https://github.com/thecallmeBilalAshiq/Glimstack/issues/21) |
| GS-11 | Release v0.1.0 (zip for manual install) | `chore/extension-release` | GS-10 | in review | [#22](https://github.com/thecallmeBilalAshiq/Glimstack/issues/22) |
| **Phase 3: Website** | | | | | |
| GS-12 | Database schema | `feat/db-schema` | GS-01 | done | [#23](https://github.com/thecallmeBilalAshiq/Glimstack/issues/23) |
| GS-13 | URL safety (SSRF guard) | `feat/url-safety` | GS-01 | done | [#24](https://github.com/thecallmeBilalAshiq/Glimstack/issues/24) |
| GS-14 | Scanner core: queue, reaper, partial reports | `feat/scanner-core` | GS-12 | done | [#25](https://github.com/thecallmeBilalAshiq/Glimstack/issues/25) |
| GS-15 | Page collector (Playwright) | `feat/scanner-page` | GS-07, GS-13, GS-14 | done | [#26](https://github.com/thecallmeBilalAshiq/Glimstack/issues/26) |
| GS-16 | DNS, email and TLS collectors | `feat/scanner-dns-tls` | GS-13, GS-14 | done | [#27](https://github.com/thecallmeBilalAshiq/Glimstack/issues/27) |
| GS-17 | RDAP, hosting, CDN, robots and sitemap | `feat/scanner-domain-hosting` | GS-16 | done | [#28](https://github.com/thecallmeBilalAshiq/Glimstack/issues/28) |
| GS-18 | Report sections H, I, J, K | `feat/report-sections` | GS-15, GS-17 | done | [#29](https://github.com/thecallmeBilalAshiq/Glimstack/issues/29) |
| GS-19 | Save report and stack history | `feat/scanner-save` | GS-15 | done | [#30](https://github.com/thecallmeBilalAshiq/Glimstack/issues/30) |
| GS-20 | Web app scaffold | `feat/web-scaffold` | GS-01 | in review | [#31](https://github.com/thecallmeBilalAshiq/Glimstack/issues/31) |
| GS-21 | Scan API | `feat/scan-api` | GS-12, GS-13, GS-20 | done | [#32](https://github.com/thecallmeBilalAshiq/Glimstack/issues/32) |
| GS-22 | Report page `/site/[domain]` | `feat/report-page` | GS-18, GS-19, GS-21 | done | [#33](https://github.com/thecallmeBilalAshiq/Glimstack/issues/33) |
| GS-23 | Scanner deploy and ops | `chore/scanner-deploy` | GS-18, GS-19 | in progress | [#34](https://github.com/thecallmeBilalAshiq/Glimstack/issues/34) |
| GS-36 | DNS: keep large TXT answers | `fix/dns-tcp` | GS-16 | done | [#63](https://github.com/thecallmeBilalAshiq/Glimstack/issues/63) |
| GS-37 | Delete screenshots with pruned scans | `fix/screenshot-retention` | GS-23 | in review | [#68](https://github.com/thecallmeBilalAshiq/Glimstack/issues/68) |
| **Phase 4: Growth** | | | | | |
| GS-24 | Extension auto-detect mode | `feat/auto-detect` | GS-10 | done | [#35](https://github.com/thecallmeBilalAshiq/Glimstack/issues/35) |
| GS-25 | Technology and category pages, sitemap | `feat/tech-pages` | GS-22 | done | [#36](https://github.com/thecallmeBilalAshiq/Glimstack/issues/36) |
| GS-26 | Report sections F, L, N and Core Web Vitals | `feat/report-extras` | GS-22 | done | [#37](https://github.com/thecallmeBilalAshiq/Glimstack/issues/37) |
| **Phase 5: Vibe score** | | | | | |
| GS-27 | Vibe scorer and labelled test set | `feat/vibe-score` | GS-07 | done | [#38](https://github.com/thecallmeBilalAshiq/Glimstack/issues/38) |
| GS-28 | Vibe score in popup and report | `feat/vibe-ui` | GS-27, GS-10, GS-22 | done | [#39](https://github.com/thecallmeBilalAshiq/Glimstack/issues/39) |
| **Phase 6: Security check** | | | | | |
| GS-29 | Passive security checks and secret masking | `feat/security-secrets` | GS-18, GS-19, GS-22 | done | [#40](https://github.com/thecallmeBilalAshiq/Glimstack/issues/40) |
| GS-30 | Vulnerable libraries via OSV.dev | `feat/security-vulns` | GS-29 | done | [#41](https://github.com/thecallmeBilalAshiq/Glimstack/issues/41) |
| GS-31 | Owner verification by DNS TXT | `feat/owner-verify` | GS-29 | done | [#42](https://github.com/thecallmeBilalAshiq/Glimstack/issues/42) |
| **Phase 7: Common errors** | | | | | |
| GS-32 | Common errors and fix tips | `feat/common-errors` | GS-15, GS-22 | done | [#43](https://github.com/thecallmeBilalAshiq/Glimstack/issues/43) |
| **Phase 8: Demo kit** | | | | | |
| GS-33 | Overall grade and case-file look | `feat/demo-grade` | GS-22, GS-29 | done | [#44](https://github.com/thecallmeBilalAshiq/Glimstack/issues/44) |
| GS-34 | Compare mode and share card | `feat/demo-compare` | GS-33 | in review | [#45](https://github.com/thecallmeBilalAshiq/Glimstack/issues/45) |
| GS-35 | Demo prep | `chore/demo` | GS-34 | in review | [#46](https://github.com/thecallmeBilalAshiq/Glimstack/issues/46) |

## 👤 Human tasks

| ID | Task | Needed before | Issue |
|---|---|---|---|
| H-1 | Trademark search (USPTO, WIPO) for **Glimstack**; domain optional: the site runs free at https://glimstack.vercel.app (D-078) | GS-20 | [#2](https://github.com/thecallmeBilalAshiq/Glimstack/issues/2) |
| H-3 | GitHub: protect `main` (require a PR, require green CI, squash merge only) | right after GS-02 | [#4](https://github.com/thecallmeBilalAshiq/Glimstack/issues/4) |
| H-4 | Create a Supabase project and add the DB URL and service key as secrets | GS-21 | [#5](https://github.com/thecallmeBilalAshiq/Glimstack/issues/5) |
| H-5 | Create a Vercel project linked to this repo | GS-20 | [#6](https://github.com/thecallmeBilalAshiq/Glimstack/issues/6) |
| H-6 | Create Cloudflare Turnstile site and secret keys | GS-21 | [#7](https://github.com/thecallmeBilalAshiq/Glimstack/issues/7) |
| H-8 | Rent a 4 GB VPS | GS-23 | [#9](https://github.com/thecallmeBilalAshiq/Glimstack/issues/9) |
| H-9 | Create a Sentry project (free tier) | GS-23 | [#10](https://github.com/thecallmeBilalAshiq/Glimstack/issues/10) |
| H-10 | Decide PLAN §22 items. All decided: #2, #3 on 2026-12-12 (D-010, D-011); #4 on-click, #5 soft "Vibe score 82%", #6 verified owners only on 2026-12-14 (D-012 → D-014). | done | [#11](https://github.com/thecallmeBilalAshiq/Glimstack/issues/11) |

H-2 (store name search) and H-7 (store developer account) were dropped: the extension ships as a zip, not through the Chrome Web Store (D-015).

---

# Phase 0: Setup

### GS-00 · Docs and agent setup
`docs/agent-setup` · Depends on: none · Status: done (PR #1)

**Goal:** give any agent the rules, the architecture record and this work queue.
- [x] `CLAUDE.md` (agent rules), `AGENTS.md` (points other agents to it)
- [x] `REARCHITECT-PLAN.md` (living architecture)
- [x] This work queue
- [x] README rewritten; name banner added to PLAN.md

**Done when:** merged to `main`. ✅ Merged 2026-12-12.

### GS-01 · Monorepo skeleton
`chore/monorepo` · Depends on: GS-00 · PLAN §15 · needs H-10 #2, #3 (decided) · Status: done ([PR #53](https://github.com/thecallmeBilalAshiq/Glimstack/pull/53))

**Goal:** an empty monorepo where `pnpm test` runs green.
- [x] Root `package.json`: `private`, pinned `packageManager` (pnpm), `engines.node` set to the current Node LTS.
  - Scripts: `build`, `test`, `typecheck`, `lint`, `format`, each running across the workspace.
- [x] `pnpm-workspace.yaml` with `packages/*` and `apps/*`.
- [x] `tsconfig.base.json` with `strict` and `noUncheckedIndexedAccess`.
- [x] `biome.json`, Vitest config, `.gitignore`, `.nvmrc`.
- [x] `packages/engine` stub: `@glimstack/engine` exporting `ENGINE_VERSION`, plus one test.
- [x] License files, per H-10:
  - If everything is public: GPL-3.0 at the root. ← chosen
  - Otherwise: GPL-3.0 in `packages/engine` and `apps/extension`.

**Done when**
- [x] On a fresh clone, `pnpm install && pnpm typecheck && pnpm lint && pnpm test` all pass.
- [x] README "Develop" section lists the real commands.

### GS-02 · CI and repo guardrails
`chore/ci` · Depends on: GS-01 · PLAN §13, §27 · Status: in review (merged in PR #54; waits for 👤 H-3)

**Goal:** every PR is checked automatically, including the rule that the architecture doc is always updated.
- [x] `.github/workflows/ci.yml` runs on every PR and on push to `main`:
  - frozen-lockfile install with pnpm cache
  - `typecheck`, `lint`, `test`
  - `pnpm audit --audit-level high`
- [x] **Doc gate** (PRs only): fail when `git diff --name-only origin/main...HEAD` doesn't include `REARCHITECT-PLAN.md`.
- [x] `.github/pull_request_template.md` with these sections:
  - card ID
  - what changed
  - how each Done-when item was verified
  - checklist: card updated, REARCHITECT updated, README updated if needed
- [x] `.github/dependabot.yml` for npm and github-actions, weekly.
- [ ] 👤 H-3 branch protection.

**Done when**
- [x] A test PR without a REARCHITECT change fails the doc gate, and one with the change passes. *(Fails on PR #55, which doesn't touch the file; passes on PR #54.)*
- [x] CI is green on `main`. *(Push run on 3742b2f.)*

---

# Phase 1: Detection engine

### GS-03 · Fingerprint updater
`feat/fingerprints` · Depends on: GS-01 · PLAN §3, §6 "Keeping fingerprints up to date" · Status: done ([PR #54](https://github.com/thecallmeBilalAshiq/Glimstack/pull/54))

**Goal:** a reproducible, pinned copy of the community fingerprints.
- [x] `scripts/update-fingerprints.ts <commit-sha>` downloads that commit of `enthec/webappanalyzer` and copies these into `packages/engine/fingerprints/upstream/`:
  - `src/technologies/*.json`
  - `categories.json`
  - `groups.json`
  - icons
- [x] Write `fingerprints/SOURCE.md` (repo, commit, date, GPL-3.0) and copy the upstream LICENSE.
- [x] Add a `fingerprints/custom/` folder with a short README on the format. Custom entries override upstream by slug.
- [x] Root script `pnpm fingerprints:update <sha>`. Commit the downloaded data.
- [x] Record the icon bundle size in REARCHITECT (the extension ships the icons). *(6,378 icons, 18.7 MB; 643 over 16 KB dropped, D-022.)*

**Done when**
- [x] Running the script twice with the same SHA leaves no git diff.
- [x] `SOURCE.md` names the SHA.

### GS-04 · Engine types and pattern parser
`feat/engine-patterns` · Depends on: GS-03 · PLAN §3, §6 step 1 · Status: done ([PR #54](https://github.com/thecallmeBilalAshiq/Glimstack/pull/54))

**Goal:** turn upstream pattern strings into compiled matchers.
- [x] `src/types.ts`: `Signals`, `Detection`, `FingerprintDb`, `Technology`, `Pattern` (shapes from PLAN §6).
- [x] `src/patterns.ts` parses `regex\;version:\1\;confidence:50` into `{ re, version, confidence }`.
  - Case-insensitive.
  - Compiled on first use and cached.
  - Confidence defaults to 100.
- [x] An invalid upstream regex is skipped and logged in a warnings list. The loader keeps going.
- [x] DB loader merges upstream with `custom/`; custom wins.

**Done when**
- [x] Unit tests cover every version form: `\1`, `\1?a:b`, `\1?:b`, `foo\1`, and no version.
- [x] Every upstream pattern compiles or appears in the warnings snapshot.
- [x] REARCHITECT "Key interfaces" points to the real types.

### GS-05 · Matchers and `getProbes`
`feat/engine-match` · Depends on: GS-04 · PLAN §3, §6 step 2 and Safety · Status: done ([PR #54](https://github.com/thecallmeBilalAshiq/Glimstack/pull/54))

**Goal:** match each signal field against every technology, and record evidence for every hit.
- [x] `src/match.ts` has one matcher per field: `url, html, text, css, scripts, scriptSrc, meta, headers, cookies, js, dom, xhr, dns, certIssuer, robots`.
  - Skip `probe` (server-only, later).
  - An empty pattern means "exists".
  - Header, cookie and meta names match case-insensitively.
  - `dom` handles both forms: a plain selector string, and the object form (`exists`, `text`, `attributes`, `properties`).
- [x] Every hit returns evidence text, for example `header x-powered-by: "Express"`. Truncate values to about 100 characters.
- [x] Input caps: HTML 1 MB, each script 100 KB, CSS and text capped too.
- [x] `getProbes(db)` returns deduplicated `{ jsPaths, domSelectors }`. *(Plus `dom`: which text/attributes/properties to read per selector, D-028.)*

**Done when**
- [x] At least one unit test per matcher type.
- [x] A test proves oversized input is capped.

### GS-06 · Resolver and `detect()`
`feat/engine-resolve` · Depends on: GS-05 · PLAN §6 steps 3–4 · Status: done ([PR #54](https://github.com/thecallmeBilalAshiq/Glimstack/pull/54))

**Goal:** the engine's public API works end to end.
- [x] Add up confidence per technology, capped at 100.
- [x] `implies` expands recursively, with a cycle guard. Evidence reads `implied by <name>`.
- [x] Apply `excludes`, then drop anything whose `requires` or `requiresCategory` isn't met.
- [x] Keep the most specific version (for example `6.6.1` over `6`).
- [x] Group results by category name.
- [x] Export `detect`, `getProbes`, `ENGINE_VERSION`, `FINGERPRINTS_VERSION` (the pinned SHA).

**Done when**
- [x] Tests cover implies chains, cycles, excludes, requires, requiresCategory and version choice.
- [x] `detect()` returns `[]` for empty or partial `Signals`. A test feeds every subset shape.

### GS-07 · Fixture recorder and golden tests
`test/engine-fixtures` · Depends on: GS-06 · PLAN §6 Tests, §17 Phase 1 · Decision D-007 · Status: done (PR #57, PR #59)

**Goal:** prove the engine on real sites, so any fingerprint update shows an exact diff.
- [x] `scripts/record-fixture.ts <url> <name>` (local only, Playwright) saves `packages/engine/test/fixtures/<name>.signals.json`.
  - Put the collection logic in `scripts/lib/collect-page.ts`. GS-15 moves it into the scanner.
- [x] Golden test: for each fixture, `detect()` output (slug, version, categories) must equal `<name>.expected.json`.
  - `pnpm test:fixtures --update` rewrites the expected files. A human reviews that diff.
- [x] Record 20 sites: WordPress, WooCommerce, Shopify, Next.js, Nuxt, Webflow, Wix, Squarespace, Laravel, Django, Rails, Ghost, a plain static site, a big SPA, and 6 more.
  - Done: the 14 named, plus Drupal, Joomla, Astro, SvelteKit, Angular and Gatsby. Big SPA = excalidraw.com.
- [x] Check every `expected.json` by hand for false positives.
  - Found 3: Fourthwall (a `confidence:0` pattern counted as proof, fixed in the resolver, D-035), PyScript (Marketo cookie) and Amazon Webstore (Amazon ads global), both fixed by `custom/` overrides (D-036).

**Done when**
- [x] All 20 fixtures pass.
- [x] Every detection has at least one evidence item.
- [x] Median `detect()` time is under 50 ms per fixture (asserted in a test). Measured 20 ms, worst 73 ms (Shopify).

---

# Phase 2: Extension

### GS-08 · Extension scaffold
`feat/extension-scaffold` · Depends on: GS-01 · PLAN §7 · H-10 #4 decided (D-012) · Status: in review

**Goal:** an installable MV3 extension with the minimum permissions.
- [x] WXT + React in `apps/extension`, named Glimstack, with placeholder icons.
- [x] Manifest permissions: `activeTab`, `scripting`, `storage`, and nothing else.
- [x] The popup shows the active tab's hostname.
- [x] Scripts: `dev`, `build`, `zip`.

**Done when**
- [x] `build` produces a zip.
- [ ] Loaded unpacked, the popup shows the hostname.
- [x] Install shows no host-permission warning.

### GS-09 · Extension collectors and detection
`feat/extension-collect` · Depends on: GS-06, GS-08 · PLAN §7 "Flow when the user clicks", "MV3 gotchas" · Status: done (PR #61)

**Goal:** a click on the icon produces real detections, entirely inside the browser.
- [x] ISOLATED-world collector:
  - capped HTML, meta tags, script `src`s, capped inline scripts
  - DOM probes
  - `document.cookie`
  - third-party hostnames from `performance.getEntriesByType('resource')`
- [x] MAIN-world collector: JS probes from `getProbes`. Return `{ path: String(value) }` only for paths that exist, and catch getters that throw.
- [x] Headers: one same-origin `fetch(location.href)`. On failure, skip header detections and show a note.
- [x] Run both collectors with `chrome.scripting.executeScript` in parallel, build `Signals`, and run `detect()` in the popup.
- [x] Restricted pages (`chrome://`, the Web Store) show a friendly message.

**Done when**
- [x] On 5 fixture sites, the popup matches the golden expected files. Header-only or HttpOnly-cookie gaps are listed in the PR.
- [x] A restricted page shows the message, not an error.

### GS-10 · Popup UI
`feat/extension-popup` · Depends on: GS-09 · PLAN §7 "Popup UI", §13 · Status: in review

**Goal:** a popup you could demo.
- [x] Results grouped by category: icon, name, version, and confidence when it's under 100. Clicking a tech shows its evidence.
- [x] Header: domain, favicon, and a **Full report →** link. The link's base URL is one constant until H-1 is done.
- [x] Copy as text. Export JSON (Blob download).
- [x] Results cached in `chrome.storage.session`, keyed by tab and URL.
- [x] Page-derived strings rendered as text. Icons come only from bundled files.
- [x] Keyboard navigation and accessible labels.

**Done when**
- [x] Component tests cover grouping and the evidence toggle.
- [ ] Checked by hand on 3 sites.
- [x] `grep -r "innerHTML" apps/extension/src` finds nothing.

### GS-11 · Release v0.1.0 (zip for manual install)
`chore/extension-release` · Depends on: GS-10 · PLAN §7 "Distribution" · Decision D-015 · Status: in review

**Goal:** anyone can download the extension as a zip and install it in Chrome with **Load unpacked**. There is no Chrome Web Store release (future plan, PLAN §19).
- [x] `pnpm --filter @glimstack/extension zip` builds `glimstack-<version>.zip`. The version comes from `apps/extension/package.json`.
- [x] `.github/workflows/release.yml`: on a `v*` tag, build the zip and attach it to a GitHub release with short release notes.
- [x] Check the README "Install the extension" steps (install, update, remove) against the real zip, and fix any difference. Remove the "nothing to download" note.
- [ ] 👤 Push the tag `v0.1.0` when you're ready to release.

**Done when**
- [ ] On a fresh Chrome profile, following only the README steps installs the extension, and the popup works on 3 sites.
- [x] Install shows no host-permission warning.
- [ ] The `v0.1.0` GitHub release has the zip attached.

---

# Phase 3: Website

### GS-12 · Database schema
`feat/db-schema` · Depends on: GS-01 · PLAN §10 · Decision D-037 · Status: done (PR #60)

**Goal:** the three tables, locked down.
- [x] `supabase/migrations/0001_init.sql`: `domains`, `scans`, `domain_technologies`, and the indexes from §10.
- [x] RLS enabled on all tables, with no policies.
- [x] A local Postgres (`compose.yaml`) for tests, with migrations applied by a script (`pnpm db:up`, `pnpm db:migrate`).

**Done when**
- [x] The migration applies to a clean Postgres. (Each test run creates and drops a fresh database.)
- [x] A test asserts RLS is on and no policies exist on every table.

### GS-13 · URL safety (SSRF guard)
`feat/url-safety` · Depends on: GS-01 · PLAN §9 "SSRF" · Decision D-006 · Status: done ([PR #54](https://github.com/thecallmeBilalAshiq/Glimstack/pull/54))

**Goal:** the server never fetches a private or internal address. This is the project's #1 security risk.
- [x] New package `packages/url-safety`.
- [x] `normalizeTarget(input)`:
  - Add `https://` when no scheme is given.
  - Allow only `http`/`https`, on ports 80 and 443.
  - Strip `user:pass@`.
  - Lowercase the hostname and convert it to punycode.
  - Reject raw IPs, `localhost`, `*.local`, `*.internal` and single-label hosts.
  - Return a typed result or error.
- [x] `resolvePublic(hostname)`: resolve A and AAAA records, and reject if **any** address isn't public unicast.
  - Use `ipaddr.js` (`process()` handles IPv4-mapped IPv6). Never hand-parse IPs.
  - Return the addresses to pin.
- [x] `safeFetch(url)`:
  - Connect to the pinned IP (undici Agent with a custom `lookup`).
  - Re-check every redirect hop, up to 5.
  - Cap response size and total time.

**Done when**
- [x] A table test rejects every bad URL from §9:
  - `127.1`, `2130706433`, `[::ffff:127.0.0.1]`, `169.254.169.254`
  - `localtest.me` (mocked DNS to 127.0.0.1)
  - a redirect into `10.0.0.1` (local test server)
- [x] Normal sites pass. *(normalizeTarget accept table; no live network in tests, D-030.)*

### GS-14 · Scanner core: queue, reaper, partial reports
`feat/scanner-core` · Depends on: GS-12 · PLAN §9 "The loop" · Decision D-008 · Status: done (PR #61)

**Goal:** a worker that claims jobs safely and never crashes on a bad scan. No real collectors yet.
- [x] Node app in `apps/scanner`, configured with `DATABASE_URL` and `SCAN_CONCURRENCY` (default 3).
- [x] Claim loop using the §9 SQL, with backoff when the queue is idle.
- [x] Reaper, every minute: scans `running` for over 2 minutes go back to `queued` when `attempts < 3`, otherwise to `failed`.
- [x] Runner: collectors run in parallel, each with its own timeout, and the whole scan gets 45 s.
  - A collector that fails or hangs becomes a section with `{ status: 'unavailable', reason }`.
- [x] `Report` type in `packages/engine/src/report.ts`:
  - `reportVersion: 1`
  - per section: `{ status: 'ok' | 'unavailable' | 'blocked', data }`
- [x] Graceful shutdown on SIGTERM: stop claiming new jobs and finish running ones.
- [x] Dockerfile: pinned Playwright base image, non-root user.

**Done when** (tests against real Postgres)
- [x] Two workers never claim the same job.
- [x] The reaper transitions are tested.
- [x] A throwing or hanging collector gives a partial report.
- [x] `docker build` passes.

### GS-15 · Page collector (Playwright)
`feat/scanner-page` · Depends on: GS-07, GS-13, GS-14 · PLAN §9, §6 Safety · Decision D-009 · Status: done

**Goal:** the rendered page becomes `Signals` and section A (technologies) and O (screenshot).
- [x] Move `scripts/lib/collect-page.ts` into the scanner. `record-fixture` now calls the scanner's code.
- [x] One Chromium process, a fresh context per scan, downloads off.
  - User-Agent: `GlimstackBot/1.0 (+https://<domain>/bot)`.
- [x] Navigate only after `normalizeTarget` and `resolvePublic` pass.
  - `page.route()` also blocks private hosts. The firewall in GS-23 is the real guarantee.
- [x] Collect:
  - main response headers
  - all cookies (including HttpOnly)
  - HTML and scripts
  - JS and DOM probes
  - network hostnames
  - an above-the-fold JPEG screenshot, uploaded to a Supabase Storage bucket
- [x] Bot challenge (for example a Cloudflare challenge): the section becomes `blocked`. Keep the other sections and never try to get past it.
- [x] Run `detect()` in `worker_threads` with a 3 s limit, and terminate the thread on timeout.

**Done when**
- [x] Scanning the 20 fixture sites matches the golden detections. (2026-12-14, page signals only: 15/20 exact, 326/335 golden detections; the rest is live churn: rotating ad exchanges, late Shopify pixels, laravel.com dropped priority-hints.)
- [x] A site that hangs is cut at the time budget.
- [x] A test proves the detect timeout kills the thread.

### GS-16 · DNS, email and TLS collectors
`feat/scanner-dns-tls` · Depends on: GS-13, GS-14 · PLAN §8 rows D, E, G · Status: done (PR #61)

**Goal:** report sections D (DNS), E (email setup) and G (SSL/TLS).
- [x] DNS: A, AAAA, CNAME, MX, NS, TXT, CAA and `_dmarc` TXT, using `node:dns/promises` with timeouts. Also feed them into `Signals.dns`.
- [x] Email: provider from MX, SPF includes mapped to sending services, DMARC policy.
- [x] TLS: connect to the pinned IP with `servername`. Read issuer, valid from/to, days left and protocol. Feed the issuer into `Signals.certIssuer`.

**Done when**
- [x] Unit tests use recorded DNS and TLS answers.
- [x] A live smoke test exists, skipped in CI.

### GS-17 · RDAP, hosting, CDN, robots and sitemap
`feat/scanner-domain-hosting` · Depends on: GS-16 · PLAN §8 rows B, C, I (robots/sitemap), M · Status: done (PR #62)

**Goal:** report sections B (hosting), C (CDN/WAF) and M (domain), plus the raw robots and sitemap data.
- [x] RDAP: registrar, created and expiry dates, age. Fetch through `safeFetch`.
- [x] Hosting: IP → ASN, provider and country from a local copy of the iptoasn.com dataset, refreshed weekly.
- [x] CDN/WAF from headers, CNAME and engine categories.
- [x] `robots.txt` and `sitemap.xml` through `safeFetch` with size caps. Feed robots into `Signals.robots`.

**Done when**
- [x] Unit tests use recorded responses.
- [x] The ASN lookup is tested on known IPs.

### GS-18 · Report sections H, I, J, K
`feat/report-sections` · Depends on: GS-15, GS-17 · PLAN §8 rows H–K · Decision D-008 · Status: done (PR #62)

**Goal:** sections for security headers, SEO, performance and privacy/trackers, as pure builders in `packages/engine/src/sections/`.
- [x] H: graded A–F. The grading rubric is written in a code comment and tested at every letter.
- [x] I: title, description, canonical, H1s, hreflang, robots meta, Open Graph and Twitter cards, JSON-LD types, robots.txt, sitemap.
- [x] J: load time, page weight, request count, third-party share. The page collector adds the timings it needs.
- [x] K: trackers from engine categories, cookies set before consent, whether a consent banner (CMP) is present.

**Done when**
- [x] Each builder has unit tests driven by fixtures.

### GS-19 · Save report and stack history
`feat/scanner-save` · Depends on: GS-15 · PLAN §9 step 4, §8 row P · Status: done (PR #62)

**Goal:** finished scans are stored, and the stack history is correct.
- [x] Save `report`, `engine_version`, `fingerprints_version`, `finished_at`, `status = 'done'`.
- [x] Upsert `domain_technologies`:
  - a new technology gets `first_seen`
  - one that's still present gets `last_seen` updated and `removed_at` cleared
  - one that's gone gets `removed_at = now()`
- [x] A blocked or partial page section **must not** mark technologies as removed.

**Done when**
- [x] Tests cover add, keep and remove.
- [x] A test proves a blocked scan leaves the stack unchanged.

### GS-20 · Web app scaffold
`feat/web-scaffold` · Depends on: GS-01 · PLAN §8 "Pages" · needs 👤 H-5 · Status: in review

**Goal:** the public site shell, deployed with a preview build per PR.
- [x] Next.js (App Router) in `apps/web`.
- [x] Pages:
  - `/`: URL box, example sites, "Get the extension"
  - `/extension`: download link to the latest release zip, plus the Load unpacked steps from the README
  - `/privacy` and `/terms`
  - `/bot`, which explains the scanner User-Agent
- [x] Strong security headers on our own site (CSP, HSTS and others). We grade other sites, so ours should score an A.

**Done when**
- [ ] The Vercel preview URL loads every page.

### GS-21 · Scan API
`feat/scan-api` · Depends on: GS-12, GS-13, GS-20 · PLAN §11, §12 · needs 👤 H-4, H-6 · Status: done (PR #62)

**Goal:** `POST /api/scans` and `GET /api/scans/:id` with fair-use limits.
- [x] `POST`, in this order:
  1. `normalizeTarget`
  2. Turnstile check
  3. If a finished scan is under 24 h old, return `{ report }`
  4. Daily limit: `count(*)` of scans for this `ip_hash` in the last 24 h must be under 20
  5. Upsert the domain, insert a queued scan, return `{ scanId }`
- [x] `ip_hash = sha256(IP_HASH_SALT + ip)`. Read the IP from Vercel's forwarded headers.
- [x] `GET` returns `{ status, report?, queuePosition? }`.
- [x] Errors are always `{ error: { code, message } }`. Over the limit returns `429` with `Retry-After`.
- [x] DB access is server-only, using the service key.

**Done when**
- [x] Route tests cover:
  - invalid URL → 400
  - failed Turnstile → 403
  - cache hit
  - over the limit → 429 with `Retry-After`
  - successful enqueue
- [x] Grepping the client bundle finds no DB key.

### GS-22 · Report page `/site/[domain]`
`feat/report-page` · Depends on: GS-18, GS-19, GS-21 · PLAN §8, §13 · Status: done (PR #62)

**Goal:** the A–Z report people share.
- [x] Server-rendered from the latest finished scan. With no scan yet, show a "Scan now" button.
- [x] While a scan runs, poll every 1.5 s and show "you're #N in line".
- [x] Sections A–E, G–K, M, O and P. Unavailable or blocked sections show the reason.
- [x] Rescan button (Turnstile). Export JSON and CSV in the browser.
- [x] Treat page-derived data as hostile: React escaping only, and links only when they're `http(s):`.
- [x] Per-domain metadata. Failed or empty scans get `noindex`.

**Done when**
- [x] The 20 fixture-site reports render.
- [x] XSS test: a report with `<script>` in the title and a `javascript:` link renders inert.

### GS-23 · Scanner deploy and ops
`chore/scanner-deploy` · Depends on: GS-18, GS-19 · PLAN §9 "Lock down the network", §10 notes, §12 · needs 👤 H-8, H-9 · Status: in progress (code done; Sentry needs H-9, Done-when needs the VPS)

**Goal:** the scanner running safely in production.
- [x] `apps/scanner/deploy/`: Docker Compose for the VPS, with a restart policy and memory and CPU limits.
- [x] Egress firewall (nftables or ufw) that drops private ranges and `169.254.169.254`, plus a doc on how to check it.
- [ ] Sentry in the scanner and the web app.
- [x] Retention: keep the latest N scans per domain, enforced by an hourly job.

**Done when**
- [ ] Inside the production container, a request to `169.254.169.254` fails.
- [ ] The SSRF table passes in production.
- [ ] A typical site scans in under 20 s.
- [ ] A blocked site gives a partial report.
- [ ] A failed scan never crashes the worker.


### GS-36 · DNS: keep large TXT answers
`fix/dns-tcp` · Depends on: GS-16 · Found in GS-29 · Status: done (PR #65)

**Goal:** large TXT answers (SPF, verification tokens) are never silently lost.
- [x] Retry a timed-out or truncated question over TCP (or a public resolver), within the collector's time limit.
- [x] Report which questions failed, so D, E, F and R say "unknown" instead of "none".

**Done when**
- [x] A recorded ETIMEOUT on TXT gives "unknown", not "no SPF".
- [x] drupal.org and github.com TXT come back on a resolver that drops large UDP answers.

### GS-37 · Delete screenshots with pruned scans
`fix/screenshot-retention` · Depends on: GS-23 · Found in the 2026-12-14 audit · Status: in review

**Goal:** the screenshot bucket never outgrows the scans that point at it.
- [x] When retention deletes scans, delete their `screenshots/<host>/<ms>.jpg` objects too.
- [x] A failed delete is retried next hour and never blocks row retention.

**Done when**
- [x] A test with a fake Storage API shows pruned scans' objects are deleted and kept ones are not.
---

# Phase 4: Growth

### GS-24 · Extension auto-detect mode
`feat/auto-detect` · Depends on: GS-10 · PLAN §7 "The big decision: permissions" · Status: done (PR #62)

**Goal:** an opt-in badge count on every page.
- [x] A Settings toggle calls `chrome.permissions.request` for the optional `<all_urls>`, `webRequest` and `cookies` permissions.
- [x] Register service-worker listeners at the top level. Store main-frame headers in `chrome.storage.session`.
- [x] Show a badge with the tech count. Turning the toggle off removes the permissions.

**Done when**
- [x] The mode is off by default.
- [x] Turning it on and off adds and removes the permissions.
- [x] A service-worker restart doesn't lose headers for open tabs.

### GS-25 · Technology and category pages, sitemap
`feat/tech-pages` · Depends on: GS-22 · PLAN §8 "Pages", "SEO" · Status: done (PR #64)

**Goal:** pages that search engines index.
- [x] `/technology/[slug]` and `/category/[slug]`: what the tech is, plus "sites using X" from `domain_technologies`.
- [x] `sitemap.xml` that lists only pages with real content.

**Done when**
- [x] Pages list real scanned sites.
- [x] The sitemap validates.

### GS-26 · Report sections F, L, N and Core Web Vitals
`feat/report-extras` · Depends on: GS-22 · PLAN §8 rows F, J, L, N · Status: done (PR #64)

**Goal:** the remaining report sections.
- [x] F: services proven by DNS TXT verification tokens.
- [x] L: third parties grouped by owner.
- [x] N: social links, plus company email and phone **found on the page** only.
- [x] J: Core Web Vitals from the PageSpeed Insights API (key in env, respect the quota).

**Done when**
- [x] Each section has tests and renders.

---

# Phase 5: Vibe score

### GS-27 · Vibe scorer and labelled test set
`feat/vibe-score` · Depends on: GS-07 · PLAN §24 · Status: done (PR #62)

**Goal:** `scoreVibe(signals, detections) → { score, label, builder?, clues[] }`, calibrated on real sites.
- [x] `vibe-signals.json`: builder fingerprints, template leftovers, the "AI default stack", phrase lists and weights. All of these are data, not code.
- [x] `src/analyzers/vibe.ts`: a builder fingerprint alone sets the score to at least 80.
- [x] Check every builder fingerprint against real sites, and list those sites in `vibe-sources.md`.
- [x] Labelled set: 30 AI-built sites (from builder showcase galleries) and 30 hand-built sites, stored as signal fixtures.

**Done when**
- [x] At least 80% of the labelled set is classified correctly (asserted in a test).
- [x] Every score lists its clues.

### GS-28 · Vibe score in popup and report
`feat/vibe-ui` · Depends on: GS-27, GS-10, GS-22 · PLAN §24 "Fairness" · H-10 #5 decided (D-013) · Status: done (PR #67)

**Goal:** show the score fairly.
- [x] Popup and report section Q, using the wording decided in H-10.
- [x] Clues always visible. Neutral tone.
- [x] A "report a wrong score" link.

**Done when**
- [x] The score shows in both places, and its clues match the engine output.

---

# Phase 6: Security check

### GS-29 · Passive security checks and secret masking
`feat/security-secrets` · Depends on: GS-18, GS-19, GS-22 · PLAN §25 · Status: done (PR #64)

**Goal:** report section R, passive only.
- [x] `src/analyzers/security.ts` covers every check in the §25 table except OSV.
- [x] The scanner fetches same-site JS files only, with caps on count and size.
- [x] Mask secrets like `sk_live_••••1a2b`. Store only the masked value and a hash.
- [x] Keys that are public by design are shown as Info.
- [x] For now, critical findings show only as a count. GS-31 adds the details.

**Done when**
- [x] A test page with planted fake keys and an old jQuery gets every issue found.
- [x] A test proves no raw secret is ever written to the DB.

### GS-30 · Vulnerable libraries via OSV.dev
`feat/security-vulns` · Depends on: GS-29 · PLAN §25 · Status: done (PR #64)

**Goal:** detected library + version → known vulnerabilities.
- [x] Query the OSV.dev API through `safeFetch`, batched, and cache results per (package, version).
- [x] Severity comes from the vulnerability's own rating.

**Done when**
- [x] A recorded OSV response gives the expected findings.
- [x] An OSV outage marks the section `unavailable`.

### GS-31 · Owner verification by DNS TXT
`feat/owner-verify` · Depends on: GS-29 · PLAN §25 · H-10 #6 decided (D-014) · Status: done (PR #67)

**Goal:** critical details visible only to the domain's owner, with no account.
- [x] Migration: `domain_verifications (domain_id, token_hash, created_at, verified_at)`.
- [x] Issue a token: show it once and store only its hash.
- [x] Check DNS for `glimstack-verify=<token>`.
- [x] Unlock details for whoever holds the token, while the record exists.
- [x] Show the site's `security.txt` contact to everyone else.

**Done when**
- [x] A test proves critical details never appear in public HTML or API output without a valid token.
- [x] Removing the TXT record locks the details again.

---

# Phase 7: Common errors

### GS-32 · Common errors and fix tips
`feat/common-errors` · Depends on: GS-15, GS-22 · PLAN §26 · Status: done (PR #64)

**Goal:** report section S: what's broken on the site, and how to fix it.
- [x] Add `consoleErrors`, `failedRequests` and `links` to `Signals`, and collect them in the scanner.
- [x] Broken links: check up to 50, slowly, using HEAD and falling back to GET, through `safeFetch`.
- [x] Run axe-core in the scanner's browser.
- [x] `src/analyzers/errors.ts` classifies errors. `fix-tips.json` holds tips keyed by error type and framework.

**Done when**
- [x] A test page with planted errors gets every error found, each with a fix tip.

---

# Phase 8: Demo kit

### GS-33 · Overall grade and case-file look
`feat/demo-grade` · Depends on: GS-22, GS-29 · PLAN §23 · Status: done (PR #66)

**Goal:** one letter a CEO reads, plus the detective style.
- [x] Overall A–F grade from 5 sub-scores. The weights live in config (Security 30, Performance 20, SEO 20, Privacy 15, Freshness 15).
- [x] Case-file styling: "Case #000123", evidence shown as clues, a verdict card per section.
- [x] Stack anatomy diagram: Hosting → CDN → Server → Framework → Frontend → Analytics → Payments.

**Done when**
- [x] The grade has unit tests.
- [x] The report renders the new look on all fixture sites.

### GS-34 · Compare mode and share card
`feat/demo-compare` · Depends on: GS-33 · PLAN §23 · Status: in review

**Goal:** your site vs a competitor, and a link preview worth sharing.
- [x] `/compare/[a]/[b]`: side by side, with differences highlighted.
- [x] An Open Graph image route that renders the grade card.

**Done when**
- [x] The compare page works for any two scanned domains.
- [ ] A shared link shows the card (checked with a link-preview debugger).

### GS-35 · Demo prep
`chore/demo` · Depends on: GS-34 · PLAN §23 "5-minute demo script", "Demo-day safety" · Status: in review

**Goal:** a demo that can't fail on the day.
- [x] A script that pre-scans the demo sites.
- [x] `docs/demo.md` with the 5-minute script.
- [ ] 👤 Record a backup screen recording.

**Done when**
- [ ] The demo runs end to end twice in a row without a hiccup.
