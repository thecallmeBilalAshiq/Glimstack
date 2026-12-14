# Glimstack Architecture (living document)

> This file explains **what is built today, how it works, and why it was built that way**. `PLAN.md` is the target design; this file is the truth about the code.
> **Every PR updates this file** (see "How to update"). If this file and the code disagree, the code is right, so fix this file.

**Last updated:** 2026-12-12 by GS-02, GS-03, GS-04, GS-05, GS-06, GS-13 (CI, fingerprints, detection engine, SSRF guard)

---

## Contents

1. [Glimstack in one minute](#1-glimstack-in-one-minute)
2. [Where we are](#2-where-we-are)
3. [Components](#3-components)
4. [System diagram](#4-system-diagram)
5. [Data flow](#5-data-flow)
6. [Deep dive: monorepo and tooling](#6-deep-dive-monorepo-and-tooling)
7. [Deep dive: fingerprint data](#7-deep-dive-fingerprint-data)
8. [Deep dive: the detection engine](#8-deep-dive-the-detection-engine)
9. [Deep dive: URL safety (the SSRF guard)](#9-deep-dive-url-safety-the-ssrf-guard)
10. [Deep dive: CI and repo guardrails](#10-deep-dive-ci-and-repo-guardrails)
11. [Security model](#11-security-model)
12. [Key interfaces](#12-key-interfaces)
13. [Environment variables and external services](#13-environment-variables-and-external-services)
14. [Known limits and shortcuts](#14-known-limits-and-shortcuts)
15. [What's next](#15-whats-next)
16. [Glossary](#16-glossary)
17. [Decisions](#17-decisions)
18. [Changelog](#18-changelog)

## How to update (every PR)

1. **Components (§3):** update the status and notes for every component you touched.
2. **Deep dives (§6–§10):** if you changed how a part works, update its deep dive. Add a new deep dive for a new component. Write for someone who has never seen the code: what it does, how, and why.
3. **Interfaces, environment and services (§12, §13):** add any new public type, API route, table, env var or external service.
4. **Security model (§11) and known limits (§14):** add new threats you defended against, and every `// shortcut:` you left.
5. **Decisions (§17):** add a row for any choice PLAN.md doesn't settle, and for any departure from PLAN.md.
6. **Changelog (§18):** add one row at the top. This is required even for docs-only PRs (CI's doc gate checks it).
7. Change **Last updated** above.

Status values: `not started` → `in progress` → `working` (merged and tested) → `live` (deployed or published).

---

## 1. Glimstack in one minute

Glimstack answers one question: **"What is this website built with?"** It is free and has no accounts.

There are two products:

| Product | Who uses it | What happens |
|---|---|---|
| **Chrome extension** | Anyone browsing | Click the icon on any site and see its stack: CMS, framework, analytics, CDN, payments, with versions and the **evidence** for each. Everything runs inside your browser. Nothing is sent to us. |
| **Website** | Anyone with a URL | Paste a URL and get an A–Z report: technologies, hosting, DNS, email setup, SSL, security headers, SEO, trackers and more. A server-side scanner visits the site in a real browser. |

**The core idea (D-002):** both products share **one detection engine** (`packages/engine`). The engine is pure TypeScript: it takes facts about a page ("this header says `x-powered-by: Express`") and returns technologies. It never fetches anything itself. So the extension (in Chrome) and the scanner (in Node on a server) run the exact same code, and a detection fixed once is fixed everywhere.

**Where the knowledge comes from:** the engine doesn't hard-code thousands of technologies. It uses the community fingerprint database from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer) (7,728 technologies, GPL-3.0), pinned to one exact commit so every result is reproducible.

**The biggest risk, and its guard:** the website fetches URLs that strangers type. Without care, someone could make our server fetch `http://169.254.169.254/` (a cloud's secret-metadata address) or internal services. `packages/url-safety` is the guard every server-side fetch must go through (§9).

## 2. Where we are

**Every phase is built and tested; nothing is deployed or released yet.** What's left is the human's: accounts (H-1, H-3 → H-6, H-8, H-9), the `v0.1.0` tag, and a few hands-on checks.

| Phase | Cards | State |
|---|---|---|
| 0 · Setup | GS-00 docs ✅, GS-01 monorepo ✅ (PR #53), GS-02 CI | GS-02 merged (PR #54); waits only for 👤 H-3 branch protection |
| 1 · Detection engine | GS-03 fingerprints, GS-04 parser, GS-05 matchers, GS-06 resolver, GS-07 golden fixtures | GS-03 → GS-06 ✅ (PR #54), GS-07 ✅ (PR #57, #59) |
| 2 · Extension | GS-08 → GS-11, GS-24 | GS-09, GS-24 ✅. GS-08, GS-10 wait for one 👤 check each. GS-11: 👤 pushes tag `v0.1.0` |
| 3 · Website | GS-12 → GS-23 | GS-12, GS-13, GS-14, GS-16 ✅. GS-15, GS-20 wait for one 👤 check each. GS-17 → GS-19, GS-21, GS-22 ✅ (PR #62). GS-23 code built (deploy compose, egress firewall + in-container check, hourly retention); Sentry and production checks need 👤 H-8, H-9 |
| 4–8 | GS-24 → GS-35 | GS-24, GS-27 ✅ (PR #62); GS-25, GS-26, GS-29, GS-30, GS-32 ✅ (PR #64). GS-36 ✅ (PR #65), GS-33 ✅ (PR #66). GS-34, GS-35 wait for 👤 checks (link preview, demo rehearsal). GS-28, GS-31 ✅ (PR #67). Every buildable card is built; the rest wait for 👤 checks |

What works today, concretely:

- `pnpm fingerprints:update <sha>` downloads a pinned upstream commit and produces a byte-identical copy every time.
- `detect(signals, db)` turns page facts into technologies with versions, confidence and evidence. For example, a page with `<meta name="generator" content="WordPress 6.6.1">`, a `x-powered-by: PHP/8.2.12` header and WooCommerce script URLs gives WordPress 6.6.1, WooCommerce 9.1.2, PHP 8.2.12, plus MySQL (implied by WordPress), each with the line of evidence that proves it.
- `safeFetch(url)` fetches a stranger's URL safely: public addresses only, pinned IPs, every redirect re-checked, size and time capped.
- CI runs typecheck, lint, tests and `pnpm audit` on every PR, and fails any PR that doesn't update this file.
- **591 tests** pass in 45 files with `DATABASE_URL` set (database tests skip without it), plus 21 golden-fixture checks.

## 3. Components

| Component | Path | Status | Built by | Notes |
|---|---|---|---|---|
| Monorepo tooling | root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `biome.json`, `vitest.config.ts` | working | GS-01 | pnpm 12, Node 26, TS 6 strict + `noUncheckedIndexedAccess`, Biome, one Vitest run for the repo (§6). GPL-3.0 `LICENSE` at the root |
| CI and guardrails | `.github/` | working | GS-02 | `ci.yml` (typecheck, lint, test, audit, doc gate), PR template, Dependabot (§10). Gate proven on PR #54 (pass) and PR #55 (fail). Waits for H-3 branch protection |
| Fingerprint data | `packages/engine/fingerprints` | working | GS-03 | Pinned copy of enthec/webappanalyzer @ `64231c0` (2026-12-10): 27 technology files (3.9 MB), 6,378 icons (18.7 MB; 643 over 16 KB dropped, D-022). `custom/` for our own entries (§7) |
| Fingerprint updater | `scripts/update-fingerprints.ts` | working | GS-03 | Downloads a commit tarball, copies the data, writes `SOURCE.md` + `upstream/source.json`. Deterministic (§7) |
| Detection engine | `packages/engine/src` | working | GS-04 → GS-07, GS-18, GS-26, GS-27, GS-29, GS-32, GS-33 | Pure TS. Loader + parser (GS-04), matchers + probes (GS-05), resolver + `detect()` (GS-06) built. Golden tests on 20 real-site fixtures (GS-07, §8) |
| Vibe scorer | `packages/engine/src/analyzers/` | built, shown | GS-27, GS-28 | `scoreVibe(signals, detections) → { score, label, builder?, clues[] }`; all patterns, phrases and weights in `vibe-signals.json`; builder fingerprints (Lovable, Bolt, v0, Base44, Replit, Emergent, Anything) each seen on live sites (`vibe-sources.md`). 52/60 (86.7%) on a labelled set of 30 AI-built + 30 hand-built live sites (`test/vibe-fixtures`, 3.5 MB, `pnpm fixture:vibe` re-records); 100% on hand-built. GS-28: stored as report section Q (built in `pageSections`; a blocked page passes its status on), shown in the report and the popup as "Vibe score N%: how strongly this site shows signs of AI-built code" (`VIBE_LINE`, labels in JSON) with clues always visible and a "Report a wrong score" link (prefilled GitHub issue); no verdict card, not part of the grade |
| Security check | `packages/engine/src/analyzers/security.ts`, `apps/scanner/src/security.ts`, `apps/scanner/src/osv.ts` | built | GS-29, GS-30 | Section R, run after detection: passive checks (secrets in inline and same-site JS ≤ 10 × 2 MB, headers, cookies, mixed content, HTTPS redirect, certificate, email auth, source maps, SRI, version leaks). Secrets stored masked + SHA-256 only. Vulnerable libraries via OSV.dev (`querybatch` through `safeFetch` POST, 24 h in-memory cache, 41 slug→npm mappings); an OSV outage marks only the library part unavailable. Critical details withheld on every report read (`CRITICAL_DETAILS` constant, `apps/web/lib/scans.ts`) until 👤 H-10 #6 |
| Overall grade | `packages/engine/src/analyzers/grade.ts`, `grade-config.json` | built | GS-33 | `gradeReport(report)`: A–F (H's scale) from Security 30, Performance 20, SEO 20, Privacy 15, Freshness 15 (weights in config); each sub-score 0–100 with reasons; unmeasured ones are weighted out and noted. Stored by the scanner as `report.grade`; web computes it for older reports |
| Demo kit | `scripts/demo-prescan.ts`, `docs/demo.md` | built | GS-35 | `pnpm demo:prescan [host…]` queues the demo sites through the real DB queue and waits for the scanner (skips fresh reports, 5 min timeout). `docs/demo.md`: the 5-minute script and demo-day safety |
| Owner verification | `apps/web/lib/owner.ts`, `app/api/verify`, `app/site/[domain]/verify`, `supabase/migrations/0002_owner_verification.sql` | built | GS-31 | `POST /api/verify {domain, token}` (normalize → Turnstile → 5 tokens per ip_hash per 24 h → domain must be scanned) returns the TXT record `glimstack-verify=<token>` once and sets an httpOnly, Secure, SameSite=Strict cookie scoped to `/site/<host>`. DB table `domain_verifications` keeps only SHA-256 + `verified_at` (RLS on, no policies). Each owner page view re-checks the row and the live TXT record (system resolver, then public resolvers; fails closed), so removing the record locks again. Section R also shows security.txt contacts (mailto/https only) to everyone else |
| URL safety (SSRF guard) | `packages/url-safety` | working | GS-13 | `normalizeTarget`, `resolvePublic`, `safeFetch` with pinned IPs and re-checked redirects. Deps `ipaddr.js`, `undici` (§9) |
| Chrome extension | `apps/extension` | working (not released) | GS-08 → GS-10 | WXT 0.21.5 + React 19, MV3, on-click: permissions `activeTab`, `scripting`, `storage` only. No content scripts; a background service worker exists only for opt-in auto-detect: two parallel `executeScript` collectors (ISOLATED: HTML, meta, scripts, DOM, `document.cookie`, resource hosts; MAIN: JS probes and DOM property probes) plus the same-origin header fetch, `detect()` in the popup, cache in `storage.session`, one entry per tab (`scan:<tabId>` with the URL it was for; best-effort, removed on tab close in auto mode). Grouped results, evidence toggle, copy text, export JSON. Fingerprint icons copied in at build (zip 10.5 MB). Matches golden detections on 5 live sites. Ships as a release zip (D-015): `.github/workflows/release.yml` builds `glimstack-<version>.zip` on a `v*` tag matching `apps/extension/package.json` (0.1.0) and attaches it with `gh release create` (GS-11). Opt-in auto-detect (GS-24): optional `<all_urls>`, `webRequest`, `cookies`; a background service worker stores main-frame headers in `storage.session` (`headers:<tabId>`) and sets a tech-count badge; the popup then uses those headers and HttpOnly cookie names (values blanked). Zip 10.5 MB |
| Database | `supabase/migrations` | working (local) | GS-12 | `0001_init.sql`: 3 tables + 4 indexes from PLAN §10, RLS on, no policies; `scans` is also the job queue. Local Postgres 17 via `compose.yaml`; `pnpm db:migrate` (`scripts/db-migrate.ts`, D-037). Not yet applied to Supabase (👤 H-4) |
| Scanner worker | `apps/scanner` | working (local) | GS-14 → GS-19, GS-26, GS-32 | Claim loop (`for update skip locked`) with idle backoff, reaper (2 min, 3 attempts), runner (per-collector timeout, 45 s budget, failures → `unavailable` sections), SIGTERM drain. Collectors: page (Playwright, one Chromium, fresh context per scan, `GlimstackBot` UA, robots.txt `GlimstackBot` rules obeyed, bot challenge → `blocked`, `page.route()` drops private hosts, screenshot → Supabase Storage), DNS + email (D, E), TLS (G, pinned IP + SNI). `detect()` in a worker thread with a 3 s kill. Docker: Node 26 on `playwright:v1.66.0-noble`, user `pwuser`. GS-17: hosting (B: IP → ASN/provider/country from a local iptoasn.com copy, downloaded at start and weekly, `ASN_DATA_PATH`), domain (M: RDAP via the IANA bootstrap, through `safeFetch`), sitemap. GS-18: page timings for J; after `detect()`, `pageSections` builds C, H, I, J, K with the engine builders (a blocked page passes its status on). GS-19: `saveScan` stores the report and upserts `domain_technologies` in one transaction (add, keep, remove; a non-ok section A never removes anything; a requeued scan writes nothing). Verified end to end on astro.build and joomla.org: every section ok except O (no storage yet). GS-26/32: `extras.ts` builds F (DNS verification tokens), L (third parties by owner), N (social + company role contacts), S (common errors with framework-aware fix tips: JS/console errors, failed requests, broken links (≤ 50 via `safeFetch` HEAD→GET), axe-core WCAG 2 A/AA, slow pages, redirect chains, SEO basics); optional PageSpeed collector adds Core Web Vitals to J |
| Web app + API | `apps/web` | live at glimstack.vercel.app | GS-20 → GS-22, GS-25 | Next.js 16 App Router: `/`, `/extension`, `/privacy`, `/terms`, `/bot`. GS-21: `POST /api/scans` (normalize → Turnstile → 24 h cache → 20/day per `ip_hash` → enqueue; shares an in-flight scan) and `GET /api/scans/:id` (status, report, queue position), errors `{ error: { code, message } }`, 429 + `Retry-After`. GS-22: `/site/[domain]` server-rendered from the latest done scan, polling every 1.5 s with queue position, sections A–E, G–K, M, O, P (P from `domain_technologies`), rescan behind Turnstile, JSON/CSV export in the browser, `http(s)`-only links, noindex for empty/failed scans. DB code only in server files; client bundle grepped clean. Static security headers in `next.config.ts`, per-request nonce CSP in `proxy.ts` (D-041). Base URL in `lib/site.ts` (`SITE_URL` = `https://glimstack.vercel.app`, D-078). Deploy needs 👤 H-5. CSP allows `challenges.cloudflare.com` for Turnstile. GS-25: `/technology/[slug]` and `/category/[slug]` (sites using each from `domain_technologies`; noindex with zero sites), `/icons/[name]` (fingerprint icons by allowlisted name, own CSP + nosniff, 30-day cache), `sitemap.xml` (sitemaps.org XSD-valid) and `robots.txt`; report technology names link to their technology page. GS-33/34: case-file view ("Case #000123" = `domains.id`, grade card, stack anatomy Hosting → Payments, verdict card per judging section, evidence as "Clues"), `/compare/[a]/[b]` side by side with the better side marked (noindex), `/og/[...domains]` 1200×630 share card via `next/og`, `openGraph`/`twitter` metadata |

## 4. System diagram

Target shape. Each box shows its status. Change a box when its status changes.

```
                 ┌─────────────────────────────────┐
                 │ packages/engine   [working]     │  fingerprints + matcher + resolver
                 │ pure functions, no I/O          │  ONE engine, used twice
                 └───────┬─────────────────┬───────┘
                         │                 │
   ┌─────────────────────▼──┐   ┌──────────▼───────────────────────────┐
   │ apps/extension         │   │ apps/scanner          [built]        │
   │ [built]                │   │ Node + Playwright, Docker, VPS       │
   │ runs in user's browser │   │ page, headers, DNS, TLS, RDAP, ...   │
   │ no server calls        │   │ every fetch via packages/url-safety  │
   └────────────────────────┘   └──────▲───────────────────┬───────────┘
                                       │ claim job          │ save report
   ┌───────────────────────────────────┴───────────────────▼───────────┐
   │ apps/web: Next.js on Vercel (pages + /api)        [built]         │
   │ report pages, scan requests, fair-use limits, Turnstile           │
   └───────────────────────────────┬───────────────────────────────────┘
                                   │
                         ┌─────────▼──────────┐
                         │ Postgres (Supabase)│  [schema built]
                         │ scans = job queue  │
                         └────────────────────┘

   packages/url-safety [working]: normalizeTarget → resolvePublic → safeFetch
   (shared by apps/web for input checks and apps/scanner for every server-side fetch)
```

## 5. Data flow

1. **Extension (no server).** The user clicks the icon. Collectors run in the page's ISOLATED world (HTML, meta, script URLs, cookies, DOM probes) and MAIN world (JS globals), then build `Signals`. The popup runs `detect(signals, db)` and renders the result. The only network request is a same-origin fetch of the current page to read its headers.
2. **Website scan.**
   - `POST /api/scans` checks the URL with `normalizeTarget`, then inserts a `queued` row into `scans`.
   - The scanner claims the row with `FOR UPDATE SKIP LOCKED` and runs the collectors in parallel. Every fetch goes through `safeFetch`; the browser is also fenced by a firewall.
   - It runs `detect()` and the section builders, then saves the report (JSONB) and updates `domain_technologies` (stack history).
   - `/site/[domain]` polls `GET /api/scans/:id` until the scan is done.

---

## 6. Deep dive: monorepo and tooling

**What:** one Git repo with pnpm workspaces. Shared code lives in `packages/*` and runnable apps in `apps/*`. Tooling scripts live in `scripts/`.

```
Glimstack/
├─ packages/
│  ├─ engine/          @glimstack/engine      pure detection engine + fingerprint data
│  └─ url-safety/      @glimstack/url-safety  SSRF guard (server only)
├─ apps/               extension (WXT), web (Next.js), scanner (Node + Playwright)
├─ scripts/            fingerprints, migrations, fixture recorders, demo pre-scan (+ tests)
├─ .github/            CI, PR template, Dependabot
├─ tsconfig.base.json  shared compiler settings
├─ biome.json          lint + format
└─ vitest.config.ts    one test run for everything
```

**How the pieces connect:** packages are not built or published. Each `package.json` points `exports` straight at its TypeScript source (`"./src/index.ts"`). Bundlers (WXT, Next.js) and Vitest compile it on the fly, and Node 26 runs `.ts` files directly (type stripping). This means no build step, no stale `dist/` folders, and "go to definition" lands in real source.

**Why each choice:**

| Choice | Why |
|---|---|
| pnpm workspaces | Share the engine between extension, web and scanner without publishing it to npm (PLAN §15) |
| TypeScript 6, not 7 (D-016) | TS 7 is the new native compiler, but it has no stable JS API yet, and Next.js and WXT call that API |
| `strict` + `noUncheckedIndexedAccess` | `arr[0]` is typed `T \| undefined`, so missing-data bugs fail at compile time. The engine handles stranger-controlled input everywhere |
| `.ts` extensions in imports (D-018) | Node 26 can only run TypeScript directly when imports name the real file |
| Engine typechecks with `types: []` and lib `es2024` (D-018) | No DOM or Node types exist inside the engine, so `fetch`, `document` or `process` there is a compile error. The "engine is pure" rule is enforced by the compiler, not by memory |
| Biome | One fast tool for lint + format. It doesn't format Markdown (D-017) or the vendored fingerprints |
| One root Vitest run (D-019) | `pnpm test` runs every package and `scripts/` in one report |

**Commands** (root `package.json` is the source of truth):

| Command | What it does |
|---|---|
| `pnpm typecheck` | `tsc` for `scripts/` and every package |
| `pnpm lint` | Biome lint + format check (CI fails on unformatted code) |
| `pnpm format` | Biome: format and apply safe fixes |
| `pnpm test` | Vitest, all projects |
| `pnpm build` | Packages with a `build` script (none yet) |
| `pnpm fingerprints:update <sha>` | Re-pin the fingerprint data (§7) |

## 7. Deep dive: fingerprint data

**What:** a copy of the community fingerprint database, pinned to one upstream commit, plus a folder for our own fingerprints.

```
packages/engine/fingerprints/
├─ SOURCE.md                 which commit, when, license, icon counts (generated)
├─ upstream/                 generated by the script, never edited by hand
│  ├─ technologies/_.json, a.json … z.json    7,728 technologies
│  ├─ categories.json        109 categories (CMS, Analytics, …) with display priority
│  ├─ groups.json            category groups
│  ├─ icons/                 6,378 icons (SVG/PNG), each ≤ 16 KB
│  ├─ source.json            { repo, commit, date, license, icon stats }, read by the engine
│  └─ LICENSE                upstream GPL-3.0 text
└─ custom/
   ├─ technologies.json      our own entries (empty today)
   └─ README.md              format and rules
```

**What a fingerprint looks like** (simplified):

```json
"WordPress": {
  "cats": [1, 11],
  "meta": { "generator": "^WordPress(?: ([\\d.]+))?\\;version:\\1" },
  "headers": { "link": "rel=\"https://api\\.w\\.org/\"" },
  "js": { "wp_username": "" },
  "implies": ["PHP", "MySQL"]
}
```

Each field is a kind of evidence (meta tag, header, JS global, …). Each value is a regex with optional tags: `\;version:\1` means "the version is capture group 1", and `\;confidence:50` means "this is only half proof". An empty pattern (`""`) means "it's enough that this exists". `implies`, `excludes`, `requires` and `requiresCategory` are rules between technologies.

**How the update works** (`pnpm fingerprints:update <sha>`):

1. Download `https://codeload.github.com/enthec/webappanalyzer/tar.gz/<sha>` into a temporary folder and unpack it with `tar`.
2. Read the commit date from the GitHub API (uses `GITHUB_TOKEN` if set, to avoid rate limits).
3. `syncFingerprints()` deletes `upstream/` and copies technologies, categories, groups, LICENSE and icons ≤ 16 KB, in sorted order.
4. Write `upstream/source.json` and `SOURCE.md`. Both use the commit date, never "today", so the output only depends on the SHA.

**Why it is built this way:**

- **Pinned commit, committed data.** Detection results only change when we choose to update, and the update is one reviewable git diff. GS-07's golden tests then show exactly which sites' results changed.
- **Deterministic.** Verified: two runs with the same SHA produced the same sha256 over every file. The test suite proves the same on a fake checkout (`scripts/test/update-fingerprints.test.ts`).
- **Icons capped at 16 KB (D-022).** Upstream's 7,021 icons total 69 MB, because a few SVGs embed huge images (one is 1.4 MB). The extension ships every icon, and a 69 MB extension is unreasonable. At 16 KB we keep 91% of icons (6,378) in 18.7 MB. Technologies whose icon was dropped show a placeholder.
- **Icons are untrusted files.** SVGs can contain scripts. Rule for the UI: render icons only with `<img src>` (which never runs SVG scripts), never inline them.
- **Vendored data is excluded** from Biome and marked `linguist-vendored` in `.gitattributes`, so it doesn't drown lint or PR diffs.
- **Custom overrides.** An entry in `custom/technologies.json` replaces the upstream entry with the same slug, whole. Whole replacement is predictable: you never get half-old, half-new patterns.
- **License.** Upstream is GPL-3.0, so the engine and extension are GPL-3.0 (D-010). `upstream/LICENSE` and `SOURCE.md` keep the attribution and the pinned commit, as the license requires.

**Current pin (D-031):** `64231c071c49ece0314dfe2de86eea20befd00c2` (2026-12-10). Upstream has 7,728 entries. The engine loads 7,720, because 8 names are duplicates that differ only in case (see §8).

## 8. Deep dive: the detection engine

**What:** a pure function, `detect(signals, db) → Detection[]`. **Signals** are facts a collector saw on a page. A **Detection** is a technology with version, confidence, categories and evidence.

**The pipeline**, one file per step:

```
 fingerprint JSON ──► db.ts: loadDb() ──► FingerprintDb (compiled once, cached)
                                                │
 page ──► collector ──► Signals ──► match.ts: match() ──► Hit[] ──► resolve.ts: resolve() ──► Detection[]
                         ▲                                                    │
                         └── match.ts: getProbes() tells collectors           └─► groupByCategory() for display
                             which JS globals and selectors to read
```

| File | Card | Role |
|---|---|---|
| `src/types.ts` | GS-04 | Every shape: `Signals`, raw upstream JSON, compiled `Technology`/`FingerprintDb`, `Detection`, `Probes` |
| `src/patterns.ts` | GS-04 | `splitTags`, `parsePattern` (pattern string → compiled regex + version + confidence) and `resolveVersion` (fills `\1`, `\1?a:b`, … from a match) |
| `src/db.ts` | GS-04 | `loadDb`: merge upstream + custom, compile everything, collect warnings. `slugify` |
| `src/match.ts` | GS-05 | `CAPS`, `prepare` (caps every input), `match` (one matcher per field, evidence per hit), `getProbes` |
| `src/resolve.ts` | GS-06 | `resolve` (confidence, implies, excludes, requires, version), `detect`, `pickVersion`, `groupByCategory` |
| `src/fingerprints.ts` | GS-06 | The bundled data: 27 static JSON imports + `defaultDb()` |
| `src/index.ts` | GS-06 | Public API, `ENGINE_VERSION` (0.1.0), `FINGERPRINTS_VERSION` (the pinned SHA) |

**Two entry points (D-024):** `@glimstack/engine` is the code (small). `@glimstack/engine/fingerprints` is the data (~4 MB of JSON). Code that only needs types or helpers, like the website's report page, never bundles the data. The data is loaded with static `import … with { type: 'json' }`: bundlers inline it, Node loads it natively, and the engine never reads files, so it stays pure.

### Step 1: load and compile (`loadDb`)

- Upstream files are merged in order. Technology identity is the **slug**: the name lowercased, with every run of other characters turned into `-` (`Node.js` → `node-js`), the same rule upstream tooling uses (D-025).
- **Duplicates:** upstream has 8 pairs that differ only in case (`FastSpring`/`Fastspring`, `WebSocket`/`Websocket`, …). The first wins and the other becomes a warning.
- **Custom entries** replace upstream entries with the same slug.
- **Everything is stored in `Map`s,** never plain objects. Upstream really has a technology named `Constructor`, and JSON can contain the key `__proto__`. With plain objects those collide with JavaScript's built-ins (prototype pollution).
- **Every regex is compiled at load (D-023).** All ~16k patterns compile in about 11 ms, and V8 still defers the expensive part to first use. Compiling up front means a broken upstream regex is found at load and listed in `db.warnings`, and the loader keeps going. Today all upstream regexes compile; the only warnings are the 8 duplicates and one cookie name written in a regex dialect JavaScript lacks (`(?i)ltpatoken`). A snapshot test fails if a fingerprint update changes this list, and a counting test proves compiled + reported = everything upstream wrote.
- **Names that are really regexes (D-026).** 20 upstream cookie names are regexes (`SESS[a-f0-9]{32}` for Drupal, `connect\.sid`). A name containing regex syntax is compiled as an anchored, case-insensitive regex. Any other name is matched exactly.
- `implies`/`excludes`/`requires` references are resolved to slugs. A reference to an unknown technology becomes a warning.
- Full load of the real data: about 45 ms. `defaultDb()` caches it.

### Step 2: match (`match`)

- `prepare()` caps every input first: HTML 1 MB, each inline script 100 KB (at most 200 scripts), text 200 KB, CSS 500 KB, robots.txt 50 KB, every other value 4 KB, lists 500 items. **Why:** page content comes from strangers, and a slow regex on a huge input could freeze a popup or a worker (ReDoS). Caps bound the worst case. Empty values are dropped, so nothing ever matches on nothing.
- Then each technology's patterns are tried against the matching field: `url, html, text, css, scripts, scriptSrc, meta, headers, cookies, js, dom, xhr, dns, certIssuer, robots`. `probe` is skipped (it would make extra requests; server-only, later).
- **Name matching:** header, cookie, meta and DNS-type names match case-insensitively. JS paths are case-sensitive (`Shopify` ≠ `shopify` in JavaScript).
- **DOM** supports both upstream forms: a plain selector ("exists"), and the object form with `exists`, `text`, `attributes` and `properties`.
- **Every hit carries evidence**, for example `header x-powered-by: "Express"`, `meta generator: "WordPress 6.6.1"`, `js Shopify exists`, `implied by WooCommerce`. Quoted text is cut to 100 characters and control characters are removed.
- **Cookie values are never shown in evidence (D-027),** only `cookie _ga exists` or `cookie session (value matches)`. A cookie value can be a session token, and reports are public.

**`getProbes(db)`:** the extension and scanner don't know about 7,720 technologies. The engine tells them what to read: 5,654 JS global paths, 1,833 DOM selectors, and for 220 selectors which text, attributes or properties to collect (D-028).

### Step 3: resolve (`resolve`)

1. **Confidence adds up** per technology, capped at 100. Two half-proofs make a sure thing. A technology whose hits add up to 0 is dropped: upstream writes `confidence:0` on patterns that only read a version (D-035).
2. **Implies** expand recursively: WooCommerce → WordPress → PHP + MySQL. An implied technology gets min(parent's confidence, the implies tag's confidence). Cycles (A → B → A) are safe: a technology is revisited only when its confidence rises, and confidence can't pass 100.
3. **Excludes:** if two detected technologies rule each other out, the more confident one stays (D-029).
4. **Requires / requiresCategory:** a technology that needs another (a WordPress plugin needs WordPress) or a category (a shop widget needs some e-commerce platform) is dropped when that's missing. A requirement met only through `implies` counts.
5. **Dropped means gone everywhere:** an excluded or dropped technology is "blocked", and the implies expansion runs again without it, so what it implied disappears too. This repeats until nothing changes. Each round blocks at least one more technology, so it always ends.
6. **Version:** the most specific wins: more dot-separated parts (`6.6.1` beats `6`), then the longer string, then the higher number.
7. Output is sorted by slug (stable for tests). `groupByCategory()` groups for display by category priority (CMS and E-commerce before Widgets).

### Performance

**Literal prefilter (D-033).** Without it, every `html` regex scanned the whole page: 143 ms median and 700 ms on a 1 MB page (GS-07 fixtures). Now `parsePattern` stores `Pattern.literals`: lowercase ASCII texts, at least one of which every match must contain (`requiredLiterals` in `patterns.ts`). The matcher runs a regex only when the lowercased value contains one of them. Long values (≥ 4 KB) also get an exact set of their ASCII trigrams, so most misses are ruled out without scanning the text. List fields (`scriptSrc`, `xhr`, …) are first checked as one joined string. Result: 25 ms median, 75 ms worst (Shopify, 1 MB HTML), with identical detections. Safe because the regexes use `i` without `u`, where case folding never maps non-ASCII to ASCII.

### How it's tested (83 tests)

| Test file | Proves |
|---|---|
| `patterns.test.ts` | Tag parsing, case-insensitivity, empty = exists, confidence clamping, invalid regex → warning. Every version form: `\1`, `\1?a:b`, `\1?:b`, `foo\1`, `\1.\2`, literals, none, and `\10` vs `\1` |
| `db.test.ts` | Slugs (including non-ASCII names), name lowercasing, custom override, duplicates, bad data → warnings, regex keys, `Constructor`/`__proto__` safety, stable order, and on the **real data** the warnings snapshot plus the compiled-count check |
| `match.test.ts` | At least one test per field type, cookie value hiding, regex cookie names, case rules, all DOM forms, every cap (HTML past 1 MB never matches), evidence truncation, prototype-key safety, `getProbes` |
| `resolve.test.ts` | Confidence sum and cap, implies chains, cycles, implied confidence and versions, excludes (including mutual), requires, requiresCategory, requirement via implies, version choice. `detect()` returns `[]` on all 16,384 subsets of empty signal fields, and on each partial shape against the real database. Plus an end-to-end WooCommerce shop on real fingerprints, confidence 0 alone detects nothing, and the `custom/` overrides fix their false positives |
| `index.test.ts` | `ENGINE_VERSION` = package version, `FINGERPRINTS_VERSION` = pinned SHA, public exports |

Two tests were checked by breaking the code on purpose: removing the HTML cap failed the cap test, and disabling `excludes` failed all 3 excludes tests.

## 9. Deep dive: URL safety (the SSRF guard)

**The threat (PLAN §9):** the website fetches any URL a stranger types. Typed naively, `http://169.254.169.254/` would make our server read the cloud's metadata service (which can leak credentials), and `http://localhost:5432` would make it talk to our own database. This is **SSRF** (server-side request forgery), the #1 security risk in this project.

**The defence is layered**, one function per layer, all in `packages/url-safety`:

```
 "Example.COM/path"                                      stranger's input
        │
        ▼  normalizeTarget()   layer 1: is this a sane public URL?
 https://example.com/path      http/https only · ports 80/443 · no user:pass@ · lowercase + punycode
        │                       no IP literals (any spelling) · no localhost/*.local/*.internal/single-label
        ▼  resolvePublic()     layer 2: where does it really point?
 [93.184.215.14, 2606:…]       DNS A + AAAA · reject if ANY address isn't public unicast
        │
        ▼  safeFetch()         layer 3: connect only where we checked
 GET, pinned to those IPs       custom undici lookup returns only the checked IPs (defeats DNS rebinding)
        │                       redirects followed by hand, max 5, every hop goes back through layers 1–2
        ▼                       body ≤ 5 MB (raw bytes, never decompressed), total time ≤ 15 s
 { status, headers, body }
```

Layer 4, the network firewall on the scanner VPS, comes in GS-23. It is the real guarantee for the headless browser, which loads subresources the code above never sees.

**Key details and why:**

- **IP spellings.** `http://127.1`, `http://2130706433`, `http://0x7f000001` and `http://0177.0.0.1` all mean 127.0.0.1. The WHATWG URL parser rewrites all of them to a dotted quad first, and `ipaddr.js` then recognises it. We never hand-parse IPs.
- **"Any address" rule.** If DNS returns one public and one private address, we refuse. An attacker controls the DNS, so they could make the client pick the private one.
- **Only the `unicast` range passes** (D-030). This is stricter than PLAN's list: it also blocks CGNAT `100.64/10`, 6to4, Teredo, NAT64, documentation and benchmark ranges, `240/4`, multicast and broadcast. `ipaddr.process()` unwraps IPv4-mapped IPv6 (`::ffff:10.0.0.1` is treated as `10.0.0.1`).
- **DNS rebinding.** An attacker's DNS can answer "public" when we check and "private" a millisecond later when the HTTP client resolves again. So the HTTP client never resolves: its `lookup` hook returns only the addresses we already checked, and refuses any other hostname.
- **Size cap on raw bytes.** We send no `Accept-Encoding` and undici's `request` doesn't decompress, so a small compressed "zip bomb" can't expand past the cap. A declared `content-length` over the cap is refused before reading.
- **Errors never include resolved IPs,** so the API can't be used to map our internal network.
- **Test hooks can't be switched on in production.** Tests need a local server on 127.0.0.1, so `safeFetch` takes `testOnly: { allowAddress, connectPort }`. Nothing (no env var, no default) sets it outside tests, and a test proves loopback stays blocked when it's absent.

**How it's tested (66 tests, no real network):**
- 22 URLs that must be rejected, each with its exact error code. They include every URL from PLAN §9 plus `0x7f000001`, `0177.0.0.1`, `[::1]`, `0`, `[fd00::1]`, `app.localhost`, `intranet.`, `file:`, `javascript:` and `localhost:5432`.
- 7 URLs that must be accepted. Examples: `bücher.de` becomes `xn--bcher-kva.de`, and `user:pass@` is stripped.
- 18 private addresses that `isPublicAddress` refuses.
- DNS cases with a mocked resolver: `localtest.me` → 127.0.0.1, mixed public + private answers, mapped IPv6, empty answers, DNS failure.
- A real local HTTP server for:
  - a redirect into `10.0.0.1`, refused on the second hop
  - a redirect to a name that resolves to 10.0.0.1, refused
  - 5 redirects allowed, a 6th refused
  - an oversized body, streamed or declared, refused
  - a hung response, cut off by the timeout
  - re-pinning after a cross-host redirect
  - proof that pinning is real: an unresolvable name is fetched only through the pin

## 10. Deep dive: CI and repo guardrails

**What runs** (`.github/workflows/ci.yml`):

| Job | When | Steps | Why |
|---|---|---|---|
| `check` | every PR and every push to `main` | frozen-lockfile install (pnpm cache), `typecheck`, `lint`, `test`, `pnpm audit --audit-level high` | `main` always works. A lockfile that doesn't match `package.json` fails, so CI tests exactly what was committed |
| `doc-gate` | PRs only | fails unless `git diff --name-only origin/<base>...HEAD` lists `REARCHITECT-PLAN.md` | This file stays true. The rule from CLAUDE.md, enforced by a machine |

- Actions are pinned by major version (`checkout@v7`, `setup-node@v7`, `pnpm/action-setup@v6`), and Dependabot proposes updates weekly. Node comes from `.nvmrc` and pnpm from `packageManager`, so CI uses exactly the local versions.
- `permissions: contents: read`: the workflow token can't write to the repo.
- `concurrency` cancels a running check when a newer commit arrives on the same branch.
- **PR template** (`.github/pull_request_template.md`): `Closes #`, card ID, what changed, how each Done-when item was verified, and the checklist (card, this file, README).
- **Dependabot** (`.github/dependabot.yml`): npm (it reads `pnpm-lock.yaml`) and GitHub Actions, weekly. Dev-dependency bumps are grouped into one PR. TypeScript major bumps are ignored while D-016 holds (PR #55 tried 6 → 7). Dependabot PRs skip the doc gate, because a bot can't write this file (D-032).
- **Merging a Dependabot PR:** merge it if `typecheck, lint, test, audit` is green. Then add a Changelog row in your next PR if the bump matters (a major version, or a security fix).
- **Still to do:** H-3 (👤) turns on branch protection so the two jobs are required. The doc gate is proven: it passed on PR #54 (which changed this file) and failed on Dependabot's PR #55 (which didn't). A skipped job counts as passed for a required check, so Dependabot PRs still merge once H-3 is on.

## 11. Security model

| Threat | Control | Where | Tested by |
|---|---|---|---|
| SSRF through typed URLs | normalize → resolve all addresses → pin IP → re-check redirects | `packages/url-safety` | `url-safety/test/*` (66 tests) |
| SSRF through the headless browser's subresources | egress firewall (DOCKER-USER + INPUT from bridges) is the guarantee; `page.route()` blocks private hosts but misses redirect hops and WebSockets; Chromium's Local Network Access blocks those too | GS-15, GS-23 | `check-egress.ts` on the VPS, route tests |
| DNS rebinding | pinned `lookup` in the HTTP client | `url-safety/src/fetch.ts` | "pinning is real" test |
| Compressed or huge responses | raw-byte cap, no decompression, timeout | `url-safety/src/fetch.ts` | size and timeout tests |
| ReDoS / huge pages freezing detection | input caps; html patterns rewritten `[^>` → `[^<>` at load; section builders bound tag regexes to one tag; scanner's 3 s detect worker limit | `engine/src/db.ts`, `match.ts`, `sections/`, `analyzers/` | time-bound tests on 200 KB–1 MB pages |
| Prototype pollution from fingerprint or page keys | `Map`s and `Object.hasOwn` | `engine/src/db.ts`, `match.ts` | `Constructor`/`__proto__` tests |
| Secrets leaking into public reports | cookie values never in evidence; secrets masked + SHA-256; critical details (and their library names in the grade) withheld from non-owners on every read | `engine/src/match.ts`, `analyzers/security.ts`, `grade.ts`, `web/lib/scans.ts` | cookie evidence, planted-key, withholding and grade-leak tests |
| XSS from page-derived strings | render as text only, links only when `http(s):` | GS-10, GS-22 | GS-22 XSS test |
| Scripts inside SVG icons | render icons with `<img>` only | GS-10 rule | GS-10 |
| Engine accidentally doing I/O | `src` typechecks with no DOM/Node types (tests have their own tsconfig) | `packages/engine/tsconfig.json`, `test/tsconfig.json` | `tsc && tsc -p test` |
| Vulnerable dependencies | `pnpm audit` in CI, Dependabot | `.github/` | CI |
| Daily-limit bypass | Turnstile + count per salted IP hash; IPv6 counted per /64 | `web/lib/scans.ts` | `clientIp` test |
| Owner-detail takeover | token hash only in DB, httpOnly/Secure/Strict cookie per host, live TXT re-check, fails closed | `web/lib/owner.ts` | owner tests |
| Unreviewed changes to `main` | PR + green CI required; release tags must be on `main` | H-3, `release.yml` | 👤 |

## 12. Key interfaces

| Interface | Defined in | Status |
|---|---|---|
| `detect(signals: Signals, db: FingerprintDb): Detection[]` | `packages/engine/src/resolve.ts` | **Real code** (GS-06) |
| `getProbes(db: FingerprintDb): Probes`, which returns `{ jsPaths, domSelectors, dom }` | `packages/engine/src/match.ts` | **Real code** (GS-05) |
| `loadDb(raw: RawFingerprints): FingerprintDb` (`technologies`, `bySlug`, `categories`, `warnings`) | `packages/engine/src/db.ts` | **Real code** (GS-04) |
| `defaultDb(): FingerprintDb`, `rawFingerprints` | `@glimstack/engine/fingerprints` → `src/fingerprints.ts` | **Real code** (GS-06) |
| `groupByCategory(detections, db): { category, technologies }[]` | `packages/engine/src/resolve.ts` | **Real code** (GS-06) |
| `Signals`, `DomHit`, `Detection`, `Probes`, `Technology`, `Pattern`, `FingerprintDb`, `Raw*` | `packages/engine/src/types.ts` | **Real code** (GS-04) |
| `parsePattern`, `resolveVersion`, `splitTags`, `slugify`, `CAPS` | `packages/engine/src/patterns.ts`, `db.ts`, `match.ts` | **Real code** (GS-04, GS-05) |
| `ENGINE_VERSION = '0.1.0'`, `FINGERPRINTS_VERSION` (pinned SHA) | `packages/engine/src/index.ts` | **Real code** (GS-01, GS-06) |
| `normalizeTarget(input): { ok: true, url, hostname } \| { ok: false, code, message }` | `packages/url-safety/src/normalize.ts` | **Real code** (GS-13) |
| `resolvePublic(hostname, { resolve? }): Promise<string[]>`, `isPublicAddress(ip)` | `packages/url-safety/src/resolve.ts` | **Real code** (GS-13) |
| `safeFetch(url, { maxRedirects=5, maxBytes=5 MiB, timeoutMs=15 s, userAgent, resolve? }): Promise<{ url, status, headers, body, redirects }>` | `packages/url-safety/src/fetch.ts` | **Real code** (GS-13) |
| `SafeFetchError` with `code`: `invalid_url`, `unsupported_scheme`, `blocked_port`, `ip_literal`, `blocked_host`, `dns_failed`, `private_address`, `too_many_redirects`, `too_large`, `timeout`, `network_error` | `packages/url-safety/src/errors.ts` | **Real code** (GS-13) |
| `syncFingerprints(srcRoot, destDir, meta, iconMaxBytes?)` | `scripts/update-fingerprints.ts` | **Real code** (GS-03) |
| `Report` (versioned, one entry per section) | `packages/engine/src/report.ts` (GS-14) | PLAN §8 |
| HTTP API | `apps/web/app/api` (GS-21) | PLAN §11 |
| Database tables | `supabase/migrations` (GS-12, GS-31: `domain_verifications`) | PLAN §10, §25 |

## 13. Environment variables and external services

| Name | Used by | Purpose | Added in |
|---|---|---|---|
| `SCAN_CONCURRENCY` | `apps/scanner` | Parallel scans per worker (default 3, PLAN §9) | GS-14 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | `apps/scanner` (page collector) | Upload screenshots to the `screenshots` bucket. Unset: section O is `unavailable`. Server-only secret | GS-15 |
| `SITE_URL` | `apps/scanner` | Base of the `/bot` link in the User-Agent (default `https://glimstack.vercel.app`) | GS-15 |
| `DATABASE_URL` | `scripts/db-migrate.ts`, schema tests | Postgres to migrate or test against. Tests skip when unset; CI sets it to a service container. Local: `postgres://postgres:postgres@127.0.0.1:54329/postgres` (`compose.yaml`) | GS-12 |
| `ASN_DATA_PATH` | `apps/scanner` | Where the iptoasn.com dataset is cached (default `/tmp/glimstack/ip2asn-combined.tsv.gz`) | GS-17 |
| `PAGESPEED_API_KEY` (optional) | `apps/scanner` | Core Web Vitals for section J via PageSpeed Insights (keyless quota is 0); unset = no vitals. Server secret | GS-26 |
| www.googleapis.com (PageSpeed Insights) | `apps/scanner` | Core Web Vitals, only with a key | GS-26 |
| api.osv.dev | `apps/scanner` | Vulnerable library lookups through `safeFetch` (POST, no key) | GS-30 |
| iptoasn.com, data.iana.org, RDAP registry servers | `apps/scanner` | IP ownership dataset (weekly download); RDAP bootstrap and domain lookups (through `safeFetch`) | GS-17 |
| `DATABASE_URL` (web) | `apps/web` | Same database for the API and report page; on Vercel use Supabase's transaction pooler (port 6543; `prepare: false`). Server secret | GS-21 |
| `IP_HASH_SALT` | `apps/web` | Salt for `ip_hash = sha256(salt + ip)`. Missing → 500. Server secret | GS-21 |
| `TURNSTILE_SECRET_KEY` | `apps/web` | Turnstile siteverify. Test value `1x0000000000000000000000000000000AA` always passes. Server secret | GS-21 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `apps/web` | Turnstile widget; inlined at build. Test value `1x00000000000000000000AA`. Public | GS-21 |
| challenges.cloudflare.com | `apps/web` | Turnstile widget and siteverify (fails closed) | GS-21 |
| `GITHUB_TOKEN` (optional) | `scripts/update-fingerprints.ts` | Raises the GitHub API rate limit when reading the pinned commit's date. Works without it | GS-03 |
| codeload.github.com, api.github.com | `scripts/update-fingerprints.ts` (developer machine only) | Download the pinned upstream tarball and commit date | GS-03 |

At runtime the scanner calls OSV.dev, RDAP servers, iptoasn.com, PageSpeed Insights and Supabase Storage, and the web app calls Turnstile (all listed above). The engine and url-safety make no calls of their own; `safeFetch` only fetches what its caller passes.

## 14. Known limits and shortcuts

Every `// shortcut:` in the code is listed here, with when to fix it.

| Where | Limit | Fix when |
|---|---|---|
| `apps/scanner/src/page/collect.ts` | Fixtures keep cookie names only, so cookie-value version patterns never fire in golden tests | A fixture needs one |
| `packages/url-safety/src/fetch.ts` | The DNS lookup isn't covered by `timeoutMs` (the OS resolver has its own timeout) | Slow DNS ever stalls scans |
| `packages/engine/src/db.ts` | `(?i)ltpatoken` (WebSphere cookie) uses a regex dialect JS lacks, so it's matched literally (listed in warnings) | Fix upstream, or add a custom entry |
| `apps/scanner/src/detect.ts` | A fresh worker thread per scan reloads the fingerprint database (~0.3 s) | Scan throughput matters: keep one warm thread, replace it after a timeout |
| `apps/scanner/src/page/robots.ts` | `*` and `$` wildcards in robots.txt rules are cut off | An owner needs pattern rules for GlimstackBot |
| `apps/scanner/src/collectors/dns.ts` | Email records come from the hostname minus `www.`, not the registrable domain | Reports for other subdomains need it (add a public-suffix list) |
| `apps/extension/src/lib/scan.ts` | In on-click mode a closed tab's single cache entry stays until the browser restarts (auto mode removes it) | The session quota ever matters |
| `apps/scanner/src/collectors/rdap.ts` | No public-suffix list: `shop.example.co.uk` falls back to `co.uk` | Such domains matter in reports |
| `apps/scanner/src/page/collect.ts` (timings) | "Own site" for third-party share is the host minus `www.` and its subdomains | Add a public-suffix list |
| `apps/web/lib/scans.ts` | Daily limit is count-then-insert, so parallel requests can exceed 20 by a few | Abuse shows up: use an advisory lock or a counting insert |
| `apps/scanner/deploy/compose.yaml` | Chromium runs with Playwright's default `--no-sandbox` (the container is read-only, capability-free and firewalled) | Before launch: add Playwright's seccomp profile and `chromiumSandbox: true` (PLAN §9) |
| `apps/web/app/sitemap.ts` | One sitemap file, capped at 50,000 URLs | Near the cap: `generateSitemaps` + an index |
| `apps/scanner/src/osv.ts` | In-process cache; unrated advisories count as medium; no paging past 1,000 results | Multiple workers or big advisory lists |
| `apps/scanner/src/security.ts` | JS files over 2 MB skipped; a 404 page over 64 KB reads as a public source map; "no SPF" requires other TXT answers | False positives reported |
| `apps/scanner/src/collectors/pagespeed.ts` | Daily PageSpeed cap is per process | Several workers: keep the count in the database |
| `packages/engine/src/sections/third-parties.ts` | Registrable domain by a 2-label/ccTLD heuristic (`google.com.pk` stays separate from Google) | Add a public-suffix list |
| `packages/engine/src/analyzers/grade-config.json` | Minimum library versions / end-of-life list is hand-kept | Freshness looks wrong for a library: update the table |
| `apps/web/lib/owner.ts` | One live TXT lookup per owner page view, no cache | DNS latency shows on owner views |
| `apps/web/lib/scans.ts` (`clientIp`) | Trusts `x-forwarded-for` as set by Vercel | Hosting moves off Vercel or behind another proxy |
| SAP Commerce Cloud fingerprint | `<script[^<>].*hybris.*.js` still backtracks (~8 s on 200 KB of `<script `), within the 3 s detect kill | Fix upstream or override in `custom/` |
| `apps/scanner/src/page/collector.ts` | `page.route()` misses redirect hops and WebSockets (firewall + Chromium LNA cover them) | An SSRF-checking forward proxy for the browser |
| Fingerprints | 643 icons (9%) dropped for size; those technologies show a placeholder | A UI review finds a common technology without an icon. Fix: add a small icon in `custom/icons/` |
| `safeFetch` | HTTPS through the pinned lookup is not covered by an automated test (only HTTP; no real network in CI) | GS-15/GS-16 live smoke tests |

## 15. What's next

| Card | Why it's next | Blocked on |
|---|---|---|
| GS-11 extension release | First public download | 👤 release tag |
| Deploy GS-20 | Vercel preview for every PR | 👤 H-5 Vercel project |
| H-3 branch protection | Make CI mandatory | 👤 after this batch merges |

## 16. Glossary

| Term | Meaning |
|---|---|
| **Card** | One unit of work in the work queue, ID `GS-NN`. One card = one branch = one PR (a batch PR may close several, D-021) |
| **Signals** | Facts a collector saw on a page: headers, meta tags, script URLs, JS globals, DOM, DNS, TLS issuer |
| **Fingerprint** | One technology's patterns, from enthec/webappanalyzer or `custom/` |
| **Pattern** | A regex with optional `version` and `confidence` tags |
| **Hit** | One pattern matched one signal. Has evidence |
| **Detection** | A technology after resolving: name, version, confidence, categories, evidence |
| **Evidence** | The human-readable reason for a detection, e.g. `header x-powered-by: "Express"` |
| **Slug** | URL-safe technology ID, e.g. `node-js` |
| **Probes** | The JS globals and DOM selectors the engine asks collectors to read |
| **implies / excludes / requires** | Rules between technologies: WooCommerce implies WordPress; one framework excludes another; a plugin requires its platform |
| **SSRF** | Server-side request forgery: tricking our server into fetching internal addresses |
| **Pinning** | Connecting to the exact IP we checked, never resolving again |

---

## 17. Decisions

Proposed decisions become Decided when their PR merges. Open decisions need the human (H-10 in the work queue).

| ID | Date | Decision | Why | Status |
|---|---|---|---|---|
| D-001 | 2026-12-12 | Product name is **Glimstack**. PLAN.md says "Stacktective". | The repo and README were renamed | Decided. Trademark and domain check still open (H-1) |
| D-002 | 2026-12-10 | One pure engine, used by both the extension and the scanner | Fix a detection once and it's fixed everywhere (PLAN §5) | Decided |
| D-003 | 2026-12-10 | No accounts | Removes auth and personal data (PLAN §1) | Decided |
| D-004 | 2026-12-10 | A Postgres table is the job queue (`SKIP LOCKED`) | No Redis to run (PLAN §5) | Decided |
| D-005 | 2026-12-12 | One branch and one PR per work-queue card, not one per phase | Smaller PRs that an agent can finish. Departs from PLAN §27 branch map | Decided (see D-021) |
| D-006 | 2026-12-12 | The SSRF guard lives in a new `packages/url-safety`, shared by web and scanner | Both need URL checks, and PLAN §15 has no place for shared server code | Decided (PR #54) |
| D-007 | 2026-12-12 | Fixtures are recorded by `scripts/record-fixture.ts` in Phase 1. The scanner reuses that code in GS-15. | PLAN §6 assumes a scanner `--record` flag, but the scanner doesn't exist until Phase 3 | Decided (GS-07) |
| D-008 | 2026-12-12 | `Report` type and section builders live in `packages/engine` | They are pure, and web, scanner and extension all need them | Decided (GS-14): `packages/engine/src/report.ts` (`REPORT_VERSION`, `Section`, `SECTION_IDS` A–O) |
| D-009 | 2026-12-12 | Screenshots go in a Supabase Storage bucket. The report stores only the path. | Images in JSONB bloat the free database | Decided (GS-15): bucket `screenshots`, path `<host>/<ms>.jpg` |
| D-010 | 2026-12-12 | Engine and extension are open source under GPL-3.0 | Required by the fingerprint license (PLAN §3) | Decided (H-10 #2) |
| D-011 | 2026-12-12 | The whole repo is public under one GPL-3.0 `LICENSE` at the root, SPDX `GPL-3.0-only`. This covers web and scanner too. | Owner's choice. The repo was already public, and one license is simplest | Decided (H-10 #3) |
| D-012 | 2026-12-14 | The extension's default mode is on-click; auto-detect stays an opt-in toggle (GS-24) | No scary install warning (PLAN §7) | Decided (H-10 #4) |
| D-013 | 2026-12-14 | Vibe score wording: "Vibe score 82%" with the line "how strongly this site shows signs of AI-built code", always with its clues | Soft wording; never reads as a verdict on the site's owner (PLAN §24) | Decided (H-10 #5) |
| D-014 | 2026-12-14 | Critical security details are shown only to owners who verify the domain by DNS TXT (GS-31); everyone else sees that a critical issue exists | Responsible disclosure (PLAN §25). `CRITICAL_DETAILS = 'owners'` stays | Decided (H-10 #6) |
| D-015 | 2026-12-12 | The extension ships as a zip on GitHub Releases, installed with **Load unpacked**. No Chrome Web Store for now. | Owner's choice: no store account or review wait, and releases go out right away. Departs from PLAN §7 "Publishing". Store publishing moved to PLAN §19. | Decided |
| D-016 | 2026-12-12 | TypeScript **6.0.x**, not 7 | TS 7 (the native Go compiler) ships only an `unstable/*` JS API. Next.js and WXT still call the TS JS API. Move to 7 once they support it | Decided (PR #53) |
| D-017 | 2026-12-12 | Biome does not format Markdown | Biome 2.6 pads Markdown tables, so every edit to a doc table would rewrite the whole table | Decided (PR #53) |
| D-018 | 2026-12-12 | Relative imports keep the `.ts` extension (`allowImportingTsExtensions`). The engine's tsconfig sets `types: []` with lib `es2024` only. | Node 26 runs `.ts` files directly (scripts, scanner) only when imports have extensions. Without DOM or Node types, the "engine is pure" rule is checked by `tsc` | Decided (PR #53) |
| D-019 | 2026-12-12 | One root `vitest run` with `test.projects: ['packages/*', 'apps/*', 'scripts']` | One command and one report. A package that needs jsdom or plugins adds its own `vitest.config.ts`. `scripts` was added in GS-03 | Decided (PR #53) |
| D-020 | 2026-12-12 | Work-queue card IDs are `GS-NN` (was `PR-NN`). GitHub issue titles use `[GS-NN]` too. | `PR-01` was easy to confuse with real pull request numbers like PR #53 | Decided |
| D-021 | 2026-12-12 | The owner commits and pushes by hand, and may ship several finished cards in one PR (this batch: GS-02, GS-03, GS-04, GS-05, GS-06, GS-13). The PR lists every `Closes #`. Agents never run git write commands; they hand over the commands instead. | Owner's choice. Fewer round trips; cards stay the unit of planning and review. Relaxes D-005 | Decided |
| D-022 | 2026-12-12 | Fingerprint icons over 16 KB are not copied. Missing icons show a placeholder | Upstream icons total 69 MB (single SVGs up to 1.4 MB). 16 KB keeps 6,378 of 7,021 (91%) in 18.7 MB, which the extension can ship | Decided (PR #54) |
| D-023 | 2026-12-12 | All patterns compile when the DB loads, not lazily per pattern | Measured: ~16k regexes compile in ~11 ms (V8 defers code generation to first use anyway). Invalid regexes then surface at load as warnings, which the card requires | Decided (PR #54) |
| D-024 | 2026-12-12 | Two engine entry points: `@glimstack/engine` (code) and `@glimstack/engine/fingerprints` (data via static JSON imports) | Code-only users (report page, types) don't bundle 4 MB of JSON. Static imports keep the engine I/O-free | Decided (PR #54) |
| D-025 | 2026-12-12 | Technology identity is the upstream slug rule. Duplicate slugs keep the first entry. References resolve by slug. All lookups use `Map` | Matches upstream tooling. 8 upstream duplicates differ only in case. A technology is named `Constructor`, so plain objects are unsafe | Decided (PR #54) |
| D-026 | 2026-12-12 | A keyed name (cookie, header, meta) containing regex syntax is matched as an anchored case-insensitive regex. Other names match exactly | 20 upstream cookie names are regexes (`SESS[a-f0-9]{32}`, `connect\.sid`); exact matching would never hit them | Decided (PR #54) |
| D-027 | 2026-12-12 | Evidence never quotes cookie values | Cookie values can be session tokens, and reports are public | Decided (PR #54) |
| D-028 | 2026-12-12 | `getProbes` returns `{ jsPaths, domSelectors, dom }`, with `dom` saying which text, attributes and properties to read per selector. `DomHit` holds arrays of values across matched elements | The card's `{ jsPaths, domSelectors }` can't express upstream's attribute/property patterns. Arrays let a pattern match any matched element, not just the first | Decided (PR #54) |
| D-029 | 2026-12-12 | Resolver rules: implied confidence = min(parent, tag); mutual excludes keep the more confident; excluded or unmet technologies are blocked and implies re-run without them | Deterministic results, and no orphan implications from a dropped technology | Decided (PR #54) |
| D-030 | 2026-12-12 | url-safety specifics: only ipaddr `unicast` passes; IP literals detected after WHATWG parsing; `dns.lookup` (honours /etc/hosts) as resolver; GET only, raw bytes, no decompression; errors omit resolved IPs; test-only `testOnly: { allowAddress, connectPort }` | Stricter than PLAN's range list. Parsing first defeats IP-spelling tricks. Raw bytes make the size cap real. Hooks exist only because a test server can't bind port 80 | Decided (PR #54) |
| D-031 | 2026-12-12 | Fingerprints pinned to enthec/webappanalyzer `64231c071c49ece0314dfe2de86eea20befd00c2` (2026-12-10) | Latest upstream commit when GS-03 was built | Decided (PR #54) |
| D-033 | 2026-12-13 | Regexes are prefiltered by required literals (`Pattern.literals`), with a trigram set for values ≥ 4 KB and a joined-list check for list fields | Measured on GS-07 fixtures: median 143 ms → 25 ms, same detections. A prefilter changes no results; a bug in it could only drop matches, which the golden tests catch | Decided |
| D-034 | 2026-12-13 | Golden files use Vitest `toMatchFileSnapshot`, so `pnpm test:fixtures --update` is Vitest's own `--update`. Fixture files are excluded from Biome | No custom update code. Biome reformatting `expected.json` broke the snapshot compare | Decided |
| D-032 | 2026-12-12 | Dependabot PRs skip the doc gate (`if: … pull_request.user.login != 'dependabot[bot]'`). Dependabot ignores TypeScript major bumps | A bot can't write this doc, so every Dependabot PR would fail forever. The TS ignore enforces D-016 instead of closing a PR every week | Decided |
| D-035 | 2026-12-13 | A technology whose total confidence is 0 is not reported (also when implied with `confidence:0`). Its version still counts once another pattern hits | Upstream uses `confidence:0` for version-only patterns (16 of them). Counting them as proof made excalidraw.com "use" Fourthwall | Decided |
| D-036 | 2026-12-13 | Upstream false positives are fixed by a whole-entry override in `custom/technologies.json`: PyScript without its `_mkto_trk` cookie (a Marketo cookie), Amazon Webstore with no patterns (product discontinued; `window.amzn` is Amazon's ad script) | Keeps the upstream copy pristine, so updates stay one clean diff. Both fixes should also go upstream | Decided |
| D-037 | 2026-12-13 | Postgres client is `postgres` (postgres.js) 3.4.10. Migrations are plain SQL in `supabase/migrations/`: production applies them with the Supabase CLI, local and test databases with `scripts/db-migrate.ts`, which records applied files in its own `migrations` schema | No client named in PLAN. postgres.js has no dependencies and handles multi-statement files; GS-14 reuses it. Pinned to 3.4.x because 4.0 was 5 days old. A separate schema keeps `public` all app tables, all RLS-locked | Decided |
| D-038 | 2026-12-13 | A collector can fill several sections and add engine `Signals` (`Collected = { sections, signals }`). `detect()` runs after all collectors, on the merged signals, and fills section A | DNS records and the certificate issuer match fingerprints too; D and E share one set of lookups; the page collector will fill H–K later | Decided |
| D-039 | 2026-12-13 | The scanner obeys `robots.txt` rules for `User-agent: GlimstackBot` only (not `*`), and reports a bot challenge as `blocked` without retrying | `/bot` promises owners this opt-out. `*` rules target crawlers; we fetch one page because a person asked | Decided |
| D-040 | 2026-12-13 | Scanner image: install with Node 26 + pnpm, run on the pinned `mcr.microsoft.com/playwright:v1.66.0-noble` with Node 26 copied in, as `pwuser`, app files root-owned | Our code runs `.ts` directly (Node 26); the Playwright image pins Chromium and its libraries to the npm version | Decided |
| D-041 | 2026-12-13 | Web CSP: per-request nonce + `'strict-dynamic'` from `proxy.ts`, no `unsafe-inline`/`unsafe-eval` in production; every page renders per request | Next.js inlines page data scripts, so the only A-grade CSP is a nonce. Cost: no static prerendering, fine at our traffic | Decided |
| D-042 | 2026-12-13 | Extension: popup-only, DOM property probes run in the MAIN world, fingerprint icons copied in by a WXT `build:publicAssets` hook (no second copy in git) | Property probes read page expandos the isolated world can't see. Icons stay single-sourced (D-022) | Decided |
| D-043 | 2026-12-13 | Section builders C, H, I, J, K live in `packages/engine/src/sections/`, exported as `@glimstack/engine/sections`. H's A–F rubric (100 points over 6 headers) is a code comment, tested at every letter | Pure and shared (D-008); a separate entry keeps the extension bundle free of them | Decided |
| D-044 | 2026-12-13 | Hosting (B) uses a local copy of the iptoasn.com dataset (public domain), not an IP API; RDAP (M) starts from IANA's bootstrap file | A scan never sends the site's IPs to a third party; no API keys or rate limits | Decided |
| D-045 | 2026-12-13 | Stack history keeps the last known version when a rescan sees the technology without one | Version patterns miss more often than presence patterns; flapping versions would be noise | Decided |
| D-046 | 2026-12-13 | Auto-detect is on exactly while Chrome holds its optional permissions (no stored flag). Worker listeners exist only while `chrome.webRequest` does, so nothing wakes the worker when it's off | One source of truth; revoking in `chrome://extensions` also turns it off | Decided |
| D-047 | 2026-12-13 | Auto mode reads HttpOnly cookies as names only; stored headers replace the in-page fetch when their URL matches the tab | Cookie values are often session secrets and could leak through export or evidence; one fewer request per page | Decided |
| D-048 | 2026-12-13 | Releases: `gh release create` with `GITHUB_TOKEN`, no third-party actions; the tag must equal the extension version and be on `main` (checked); tests aren't re-run on tags | Tags come from green `main`; fewer supply-chain dependencies | Decided |
| D-049 | 2026-12-13 | `POST /api/scans` returns the in-flight scan for a domain instead of queueing another, and a cached report is free; neither counts toward the daily limit. 202 = queued, 200 = cached; both carry `domain` | Repeat clicks and shared links shouldn't burn the limit or duplicate work | Decided |
| D-050 | 2026-12-13 | Turnstile fails closed on network errors and doesn't send `remoteip` (privacy). Rescan shows only when the report is over 24 h old | The API would return the cached report anyway | Decided |
| D-051 | 2026-12-13 | No `server-only` package: DB code lives only in files imported by route handlers and server components, and the client build is grepped for DB strings | Avoids a dependency; the grep is the real check | Decided |
| D-052 | 2026-12-13 | Home form redirects to `/site/<host>?scan=1`, which starts the scan once Turnstile passes. CSV export is one `section,field,value` row per value, formula-escaped | One scan flow; CSV opens safely in spreadsheets | Decided |
| D-053 | 2026-12-13 | Vibe score = min(100, sum of clue weights); any builder fingerprint lifts it to ≥ 80; the shared "AI default stack" is capped at 40, below the 50 "some signs" line. A builder fingerprint ships only once seen on a live site; general Wix/Framer/Webflow never count as AI | PLAN §24: a stack alone must never label a site. Misses (custom-domain AI sites with no builder marker) are the price of zero false positives on hand-built sites | Decided |
| D-054 | 2026-12-13 | Vibe labels are neutral placeholders in `vibe-signals.json` until 👤 H-10 #5 settles the wording. Vibe fixtures are trimmed and emails redacted to `redacted@<domain>` | Wording is a product decision; fixtures stay small and hold no personal data | Decided |
| D-055 | 2026-12-13 | Egress firewall rules go in iptables `DOCKER-USER` (new connections to private v4/v6 ranges dropped) plus host `OUTPUT` for 169.254.169.254; `check-egress.ts` proves it with raw TCP from inside the container | ufw and plain OUTPUT rules don't see container traffic; the check must bypass app code to prove the network layer | Decided |
| D-056 | 2026-12-13 | Retention keeps the latest 5 reports and the latest 5 failures per domain (ranked separately, so failed rescans never push out the last report) and never deletes a scan under 24 h old or one still queued/running; hourly in the scanner process | Under-24 h scans count toward the daily limit (GS-21) | Decided |
| D-057 | 2026-12-13 | Icons are served by a route handler straight from the engine's icon folder: only names listed in the fingerprints, traced into the build, with `default-src 'none'; sandbox` CSP and nosniff | No 19 MB copy in `public/`; an SVG can never run script | Decided |
| D-058 | 2026-12-13 | "Real content" = a current `domain_technologies` row: it decides noindex for technology/category pages and which reports enter the sitemap. Routes follow PLAN §8 (`/technology/`), category slugs are `slugify(name)`. One sitemap file capped at 50k URLs | Thin pages stay out of search; split with `generateSitemaps` near the cap | Decided |
| D-059 | 2026-12-13 | Security findings are section R (`{ findings[], libraries, withheldCritical? }`), built after detection because they need A, E, G, H. The withholding rule is one constant, `CRITICAL_DETAILS = 'owners'`, applied in `apps/web/lib/scans.ts` to every report leaving the server; the DB keeps masked value + unsalted SHA-256 for owner matching (GS-31) | D-014 / H-10 #6 still open: flipping one constant publishes details. Real keys have too much entropy to brute-force from a hash | Decided |
| D-060 | 2026-12-13 | `safeFetch` gains `method: 'POST'` + JSON body (never follows redirects), used only for fixed APIs (OSV.dev). Amends D-030 | OSV's batch API is POST-only | Decided |
| D-061 | 2026-12-13 | Severities: HSTS/CSP missing = medium, other headers low; cookie without Secure = medium; unrated advisories = medium; Stripe test keys not reported. Mixed content and SRI read from rendered HTML; cookie flags from the document's `Set-Cookie` | Chromium upgrades mixed requests before the network log sees them; Playwright reports unset SameSite as Lax | Decided |
| D-062 | 2026-12-13 | Section N stores company data only: social links from a known-network table (LinkedIn only `/company/`, `/school/`, `/showcase/`; share/login paths dropped); emails only from `mailto:` role mailboxes (info@, sales@, support@…) on the site's own domain; phones only from `tel:` links (≤ 3). Shown as text, never as links | CLAUDE.md: no data about people. A role mailbox on the company's domain is company data by definition | Decided |
| D-063 | 2026-12-13 | Core Web Vitals come only from PageSpeed Insights with a key (per-process daily cap, stops for the day on 429), showing CrUX p75 and lab values with Google's thresholds. F merges our token list with engine TXT evidence. L groups by an owner table, else registrable domain | Measuring vitals ourselves in one headless run would be noisy and unrepresentative | Decided |
| D-064 | 2026-12-13 | Broken = 404, 410, 5xx or an unresolvable host; 401/403/429, timeouts and SSRF-refused links are not reported. Link checks and axe-core run after detection with their own deadlines (12 s, 8 s), outside the 45 s collector budget. `safeFetch` gains `HEAD`. axe-core 4.14.1 (named in PLAN §26), injected over CDP so page CSP can't block it | Avoid false alarms; a slow check only drops its own part of S | Decided |
| D-065 | 2026-12-13 | DNS: one quick try on the system resolver (1.5 s), then one retry through public resolvers (1.1.1.1, 8.8.8.8; 2 s) only when it gave no answer. Questions that still fail are listed in D's `unanswered`, and E marks SPF/DMARC `unknown`; R never reports "no SPF/DMARC" from an unknown | Some routers drop large UDP answers; worst case ~3.5 s, inside the 10 s collector limit. Replaces the GS-29 "other TXT came back" heuristic | Decided |
| D-066 | 2026-12-14 | The overall grade reuses H's letter scale; sub-score rubrics are in `grade.ts`'s header comment (Security: severity penalties incl. withheld criticals; Performance: PageSpeed score else banded load/weight/requests/third parties; SEO and Privacy: penalties; Freshness: hand-kept minimum versions + OSV + certificate expiry) | One scale across the report. PLAN calls the weights placeholders: 👤 review them | Decided |
| D-067 | 2026-12-14 | `Report.grade` is optional and set at scan time (no `REPORT_VERSION` bump); the case number is the domain's `domains.id`; verdict cards only on sections that judge (A, C, E, G, H, I, J, K, R, S), none when DNS left DMARC unanswered | A grade shouldn't shift when rubrics change later; one case per domain needs no migration | Decided |
| D-068 | 2026-12-14 | Compare pages are noindex; the share card route is excluded from the page CSP (like `/icons`), cached 1 h, renders text only; the demo pre-scan uses the real DB queue, not an in-process scan | Endless thin pairs don't belong in search; the demo exercises the real path | Decided |
| D-069 | 2026-12-14 | The vibe score is report section Q (PLAN §8), set with C and H–K; it has no verdict card and is not part of the grade. Older reports show Q as "not collected" instead of a score computed from detections alone | The score describes, never judges (PLAN §24); stored reports lack the signals (html, text) it needs, and a detections-only score would undercount | Decided |
| D-070 | 2026-12-14 | "Report a wrong score" opens a prefilled GitHub issue instead of PLAN §24's `/contact` page | The site has no contact page; privacy, terms and /bot already point to GitHub issues | Decided |
| D-071 | 2026-12-14 | Owner verification has no accounts and no signed session: the cookie holds the token, the DB holds its SHA-256, and every owner view re-checks the row and the live `glimstack-verify=` TXT record at the report's hostname. Unverified tokens expire after 24 h; 5 per salted IP per day behind Turnstile; only for scanned domains | PLAN §25 "anyone holding the token while the record exists"; removing the record locks on the next load; no server secret to manage | Decided |
| D-072 | 2026-12-14 | Critical details unlock only on `/site/[domain]` (and its exports) for a verified owner; API responses, share images and compare pages always withhold them. The scanner reads `/.well-known/security.txt` (RFC 9116) and keeps up to 3 mailto/https `Contact:` values (no `tel:`) | One narrow unlock path; security.txt is published for automated readers and gives everyone else a disclosure contact | Decided |
| D-073 | 2026-12-14 | Fingerprint html patterns get `[^>` rewritten to `[^<>` at load; section builders bound tag regexes to a single tag; the literal prefilter skips `{n,m}` counts and escape digits | Quadratic backtracking took 68 s on 200 KB of `<link ` (now ms); serialized DOM escapes `<` in attributes, so no match is lost (golden files unchanged). The prefilter bug silently disabled 6 fingerprints | Decided (audit) |
| D-074 | 2026-12-14 | Engine `src` typechecks alone with no Node/DOM types (tests get `test/tsconfig.json`); `URL` is not used in the engine. Grade reasons count critical vulnerable libraries instead of naming them | Test files were leaking Node globals into the purity check. The stored grade leaked withheld library names | Decided (audit) |
| D-075 | 2026-12-14 | Daily limits count IPv6 clients per /64; `security.txt` mailto contacts kept only for role mailboxes; `isPublicAddress` rejects `::/96` | One home connection owns a whole /64; no data about people; `::7f00:1` is 127.0.0.1 | Decided (audit) |
| D-076 | 2026-12-14 | Scanner: Chromium launched without Playwright's own SIGTERM/SIGINT handlers (the drain closes it); a crashed browser is replaced; saves and failures require the attempt number; `/data` owned by `pwuser`; `.env` never enters the image | All proven failures in the audit: lost scans on shutdown, permanently dead browser, a stalled attempt overwriting its retry, section B never loading in production, secrets baked into the image | Decided (audit) |
| D-077 | 2026-12-14 | Extension: one cache entry per tab (best-effort write); collectors survive sandboxed pages and prototype tricks (null-prototype result, guarded `document.cookie`) | A full session quota broke every scan; `Object.prototype.then` could hang the popup | Decided (audit) |
| D-078 | 2026-12-14 | The site runs on the free Vercel address `https://glimstack.vercel.app` (no custom domain). It is the one value in `apps/web/lib/site.ts`, `REPORT_BASE` in the extension, and the scanner's default `SITE_URL` | Owner's choice: keep everything free. A custom domain later is a one-constant change per app | Decided |
| D-079 | 2026-12-14 | Website design system in plain CSS (`globals.css` tokens matching the README hero, full dark theme), Inter + JetBrains Mono via `next/font` (self-hosted, so `font-src 'self'` holds), plain `<img>` instead of `next/image` (its inline style would break the CSP), Turnstile `interaction-only` on Rescan. The site credits its developers in a home-page "Built by" section and every page footer | Premium look without new dependencies or a weaker CSP; the owners asked for visible developer credit | Decided |
| D-080 | 2026-12-14 | The website is **dark only** with a "robot vision" look (owner's request, replacing a first purple/cyan neon pass the owner rejected as generic): warm black, bone white and one signal orange (`#ff5a1f`), no text gradients or glass. Fonts via `next/font`: Geist, Geist Mono, and Doto (dot-matrix) for numbers, grades and readouts. The hero is a CSS-only scanner: a laser sweeps a page wireframe, targeting brackets (eight-gradient corners) lock onto parts in turn and name them, a radar spins, and a counter climbs to a grade using an animated `@property --found` integer. Cards close brackets in on hover; scroll reveals use `animation-timeline: view()` where supported. No page script is added. Everything stops under `prefers-reduced-motion`, which shows the finished scan. Team cards link GitHub, LinkedIn and portfolio (`TEAM` in `lib/site.ts`); photos are 460 px. |
| D-081 | 2026-12-14 | `pnpm test` runs with `--testTimeout=30000 --hookTimeout=60000`. The real-Postgres suites each create, migrate and drop a throwaway database in `beforeAll`/`afterAll`; on a 2-core CI runner, beside Chromium tests, that sometimes passed Vitest's 5 s / 10 s defaults and failed unrelated PRs (the docs-only deploy-guide PR and the redesign PR). A root `test.testTimeout` does not reach glob-listed projects; the CLI flag does (checked). Real hangs still fail, after 30 s. |

## 18. Changelog

Newest first. One row per PR.

| Date | Card | Change |
|---|---|---|
| 2026-12-14 | Robot vision redesign | Replaced the neon theme (D-080): new palette and fonts, scanner hero, dot-matrix metrics, monochrome logo marquee, numbered HUD cards, team photos in targeting brackets with a scan line, radar call to action. Removed the cursor spotlight (`app/glow.tsx`). Report pages pick up the palette; their grade letter uses the dot-matrix font. |
| 2026-12-14 | fix: CI test timeouts | Raised Vitest time limits for the whole run (D-081), fixing the flaky real-Postgres hook timeouts seen on PRs. All 47 test files pass against local Postgres. |
| 2026-12-14 | Neon website redesign | Dark-only neon theme for every page; new home (centred hero with animated gradient headline, rotating-border scan box, metrics, printing terminal, logo marquee from real fingerprints, spotlight cards, "Developed by" cards with GitHub/LinkedIn/Portfolio). Old hero mock CSS removed. `test/home.test.ts` checks every marquee logo exists and every team link is https. D-080 |
| 2026-12-14 | docs: visual deploy guide | `docs/deploy-guide.md` rewritten for collaborators: architecture and scan-flow diagrams (Mermaid), an 8-step checklist with times, click-path boxes per service, a private-note list of the 6 values to collect, and the local-port mistake added. No code. |
| 2026-12-14 | Web redesign, deploy guide | Every page redesigned (home hero with animated scan visual, feature grid, A–S tiles, extension showcase, "Built by" team cards; report header with grade card, stat tiles, stack anatomy, sticky section nav, section cards, styled empty/queue/error states; compare, extension, bot, legal, verify, technology, category, 404, error). Footer credits Muhammad Bilal Ashiq & Tayyaba Imtiaz (tested). `docs/deploy-guide.md`: the free setup step by step, why each service, and the mistakes we hit. README marked live. D-079 |
| 2026-12-14 | Launch (free) | `v0.1.0` released (zip attached). Supabase project live: migrations 0001 + 0002 applied, RLS on all 4 tables, 0 policies. Website deployed at https://glimstack.vercel.app; placeholder `glimstack.com` replaced in web, extension, scanner and the README banner (D-078) |
| 2026-12-14 | Docs | README redesigned: animated hero and scan-flow SVGs (`docs/assets/`, light and dark, `prefers-reduced-motion` respected), real screenshots of the report, compare card and popup, A–S report table, Mermaid architecture diagram, stack badges, long command and layout references folded into sections. Every fact from the old README kept |
| 2026-12-14 | GS-37 | Retention deletes a pruned scan's screenshot first (Storage bulk delete), then the row; if Storage fails, those rows stay and are retried next hour, so no object is orphaned. Tests on real Postgres |
| 2026-12-14 | Audit | Whole-repo audit by four independent reviewers, every bug proven before fixing, each with a regression test. **Engine:** prefilter disabled 6 fingerprints; quadratic ReDoS (68 s → ms) in html patterns and builders; grade leaked withheld library names; purity check was off; WebSphere cookie; fixture masking gaps; protocol-relative SRI. **Scanner:** SIGTERM killed Chromium mid-drain; crashed browser never replaced; context leak after timeout; stalled attempt overwrote its retry; retention could delete the last report; ASN volume unwritable; `.env` in the image; ASN refresh drift. **Web:** IPv6 limit bypass; ported hosts 404; CSP-broken 404/error pages; double data load; endless polling on 500s. **Extension/CI:** sandboxed pages, `Object.prototype.then` hang, session quota exhaustion, release from a non-main tag; CI now builds the extension. Plus `::/96` rejected, firewall INPUT rule, role-only security.txt mailto. GS-15's 20-site golden check: 326/335 detections. D-073 → D-077 |
| 2026-12-14 | GS-31 | Owner verification by DNS TXT: token (hash-only in DB, httpOnly cookie) + live `glimstack-verify=` record unlocks critical details on `/site/[domain]`; removing the record locks again; 5 tokens/IP/day behind Turnstile; security.txt contacts for everyone else; migration 0002. Real-Postgres tests and an end-to-end browser run with faked DNS. D-071, D-072 |
| 2026-12-14 | GS-28 | Vibe score in the popup and report section Q, worded per D-013, clues always shown, "Report a wrong score" link; checked live on a Lovable site (100%, builder Lovable) and astro.build (5%). D-069, D-070 |
| 2026-12-14 | GS-33, GS-34, GS-35 | Overall A–F grade from 5 weighted sub-scores (stored by the scanner, computed for older reports), case-file look, stack anatomy, verdict cards; `/compare/[a]/[b]` and the share-card OG image; `pnpm demo:prescan` and `docs/demo.md` (dry run: 4 sites in 46 s, rerun 0.14 s); unknown SPF/DMARC render test. 543 tests. Decisions D-066 → D-068 |
| 2026-12-13 | GS-36 | DNS retries unanswered questions through public resolvers; `unanswered` in D, `unknown` in E; R and the report show "unknown" instead of "none". Live: github.com, drupal.org, joomla.org TXT now answered in ≤ 3.6 s. D-065 |
| 2026-12-13 | GS-26, GS-32 | Sections F (verified services), L (third parties by owner), N (social + company contact, company-only rule), J Core Web Vitals via PageSpeed (needs key), S common errors with fix tips incl. axe-core accessibility and broken links. CI installs Chromium so real-browser tests run. Recorder drops links/console data from fixtures. Decisions D-062 → D-064 |
| 2026-12-13 | GS-29, GS-30 | Section R: passive security checks (secrets masked + hashed, headers, cookies, mixed content, HTTPS, certificate, email, source maps, SRI, version leaks) and OSV.dev vulnerable libraries (batched, cached); critical details withheld on every report read; `safeFetch` POST. Planted-key end-to-end test proves no raw secret is stored. Live scans of 9 sites. Decisions D-059 → D-061 |
| 2026-12-13 | GS-23 (code), GS-25 | **Ops:** `apps/scanner/deploy/` (compose with limits, read-only, no capabilities), `firewall.sh` (DOCKER-USER egress drops), `check-egress.ts` (in-container proof), hourly retention. **Pages:** technology and category pages, icon route, sitemap.xml, robots.txt; tests on real Postgres, sitemap XSD-valid. Decisions D-055 → D-058 |
| 2026-12-13 | GS-27 | Vibe scorer (`scoreVibe`, data in `vibe-signals.json`, sources in `vibe-sources.md`), 60 labelled live-site fixtures, 86.7% accuracy asserted ≥ 80%; recorder `pnpm fixture:vibe`; mask-secrets test covers vibe fixtures |
| 2026-12-13 | GS-21, GS-22 | `POST /api/scans`, `GET /api/scans/:id` with Turnstile, 24 h cache, daily limit per salted IP hash; `/site/[domain]` report with polling, all sections, stack history, exports, noindex rules; CSP allows challenges.cloudflare.com. Route tests on real Postgres; 20 fixture reports render; XSS test. Decisions D-049 → D-052 |
| 2026-12-13 | GS-11, GS-17, GS-18, GS-19, GS-24 | **Release:** zip `glimstack-0.1.0.zip`, `release.yml` on `v*` tags, README install/update/remove steps checked against the real build. **Auto-detect:** optional permissions, service worker with header storage and badge, HttpOnly cookie names. **Scanner:** hosting (iptoasn.com, local), RDAP domain, sitemap, page timings; engine section builders C, H (A–F rubric), I, J, K (`@glimstack/engine/sections`); stack history in one transaction. Decisions D-043 → D-048 |
| 2026-12-13 | GS-08, GS-09, GS-10, GS-14, GS-15, GS-16, GS-20 | **Extension** (`apps/extension`): on-click MV3 popup, collectors, `detect()`, grouped results with evidence, copy/export, session cache; 25 tests; matches golden on 5 live sites. **Scanner** (`apps/scanner`): queue claim + reaper + runner + SIGTERM drain, page collector (moved `collect-page.ts` here; recorder uses it), robots.txt opt-out, bot-challenge detection, private-host route blocking, screenshot upload, DNS/email/TLS collectors with recorded-answer tests, `detect()` in a killable worker thread, Dockerfile (builds; runs as `pwuser`). `Report` type in the engine. **Web** (`apps/web`): Next.js shell, 5 pages, security headers + nonce CSP. Decisions D-038 → D-042; D-008, D-009 decided. 268 tests |
| 2026-12-13 | GS-12 | `supabase/migrations/0001_init.sql` (domains, scans, domain_technologies, §10 indexes, RLS on, no policies). `compose.yaml` (Postgres 17, 127.0.0.1:54329), `pnpm db:up`, `pnpm db:migrate`. Schema tests on a throwaway database: applies clean and re-runs as a no-op, RLS on and no policies on every public table, indexes, constraints. CI `check` job gets a Postgres service and `DATABASE_URL`. Dependency `postgres` (D-037). 215 tests |
| 2026-12-13 | GS-07 | Finished: 20 fixtures (re-recorded ghost → troyhunt.com and rails → dev.to, which detected Hugo and GitHub Pages before). Median `detect()` 20 ms, worst 73 ms. Every `expected.json` checked by hand: resolver drops confidence-0 detections (D-035); `custom/` overrides for PyScript and Amazon Webstore (D-036). Collector no longer crashes on JS globals that `String()` can't convert (woocommerce.com). 211 tests |
| 2026-12-13 | GS-07 | WIP: `scripts/lib/collect-page.ts` (Playwright → Signals), `pnpm fixture:record`, golden test via `toMatchFileSnapshot` (`pnpm test:fixtures --update` rewrites), 11 fixtures. Playwright added (card names it). Literal prefilter in the matcher (D-033): median `detect()` 143 ms → 25 ms, golden outputs unchanged. The recorder masks token-shaped strings (`scripts/lib/mask-secrets.ts`); a test fails if any fixture holds an unmasked one |
| 2026-12-12 | GS-02 follow-up | PR #54 merged: GS-03 → GS-06 and GS-13 set to `done`; GS-02 waits only for H-3. Doc gate proven (pass on #54, fail on #55). Dependabot PRs now skip the doc gate, and TypeScript major bumps are ignored (D-032, enforcing D-016); PR #55 (TS 7) is closed. D-006, D-022 to D-031 marked decided |
| 2026-12-12 | GS-02, GS-03, GS-04, GS-05, GS-06, GS-13 | **CI:** `ci.yml` (typecheck, lint, test, audit; doc gate on PRs), PR template, Dependabot. **Fingerprints:** `scripts/update-fingerprints.ts` + tests; pinned enthec/webappanalyzer @ `64231c0`, 27 files, 6,378 icons (18.7 MB, D-022), `custom/`, `.gitattributes`. **Engine 0.1.0:** types, pattern parser, loader with warnings, 15 field matchers with caps and evidence, `getProbes`, resolver, `detect()`, `groupByCategory`, data entry `@glimstack/engine/fingerprints`. **url-safety:** `normalizeTarget`, `resolvePublic`, `safeFetch`. 153 tests. Root `@types/node`, `typecheck` covers `scripts/`. This file rewritten as a full explainer (deep dives, security model, glossary). Decisions D-021 to D-031; D-016 to D-019 marked decided |
| 2026-12-12 | GS-01 | Monorepo skeleton: pnpm 12 workspaces (`packages/*`, `apps/*`), Node 26, TypeScript 6.0.3, Biome 2.6, Vitest 5.1. `@glimstack/engine` stub with `ENGINE_VERSION` and one test. GPL-3.0 `LICENSE` at the root (D-010, D-011 decided). Added D-016 to D-019. README Development section lists the real commands. Renamed card IDs from `PR-NN` to `GS-NN` in every doc and issue title (D-020). |
| 2026-12-12 | docs: zip distribution | Dropped the Chrome Web Store release (D-015). GS-11 is now a zip release with install steps. Removed H-2 and H-7 (issues #3 and #8 closed as not planned). Store publishing listed under future plans (PLAN §19). README rewritten. |
| 2026-12-12 | GS-00 follow-up | Created 45 GitHub issues (35 cards #12–#46, 10 👤 tasks #2–#11) with milestones Day 1 and Day 2 and native blocked-by links. Added the Issue column to the work queue. Project board linked in README. |
| 2026-12-12 | GS-00 | Added CLAUDE.md, AGENTS.md, this file and the work queue. Rewrote README. Added a name banner to PLAN.md. No code. |
