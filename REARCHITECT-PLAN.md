# Glimstack Architecture (living document)

> This file describes **what is built today** and why it differs from the plan. `PLAN.md` is the target design.
> **Every PR updates this file** (see "How to update"). If this file and the code disagree, the code is right, so fix this file.

**Last updated:** 2026-12-12 by GS-01 (monorepo skeleton)

---

## How to update (every PR)

1. **Components:** update the status and notes for every component you touched.
2. **Interfaces, environment and services:** add any new public type, API route, table, env var or external service to its section.
3. **Decisions:** add a row for any choice PLAN.md doesn't settle, and for any departure from PLAN.md.
4. **Changelog:** add one row at the top. This is required even for docs-only PRs.
5. Change **Last updated** above.

Status values: `not started` → `in progress` → `working` (merged and tested) → `live` (deployed or published).

---

## Current state

Monorepo skeleton only (GS-01): pnpm workspaces, TypeScript 6, Biome and Vitest. `@glimstack/engine` is a stub that exports `ENGINE_VERSION`. There is no infrastructure and there are no accounts yet.

## Components

| Component | Path | Status | Built by | Notes |
|---|---|---|---|---|
| Monorepo tooling | root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `biome.json`, `vitest.config.ts` | working | GS-01 | pnpm 12, Node 26, TS 6 strict + `noUncheckedIndexedAccess`, Biome, one Vitest run for the repo. GPL-3.0 `LICENSE` at the root |
| Detection engine | `packages/engine` | in progress | GS-01 → GS-07 | Pure TS. Fingerprints + matcher + resolver (PLAN §6). Today: stub exporting `ENGINE_VERSION`. Its tsconfig has no DOM or Node types, so I/O fails typecheck (D-018) |
| Fingerprint data | `packages/engine/fingerprints` | not started | GS-03 | Pinned copy of enthec/webappanalyzer, GPL-3.0 |
| URL safety (SSRF guard) | `packages/url-safety` | not started | GS-13 | Shared by web and scanner (D-006) |
| Chrome extension | `apps/extension` | not started | GS-08 → GS-11 | WXT + React, MV3, on-click mode (PLAN §7). Ships as a release zip for Load unpacked (D-015) |
| Database | `supabase/migrations` | not started | GS-12 | 3 tables; `scans` is also the job queue (PLAN §10) |
| Scanner worker | `apps/scanner` | not started | GS-14 → GS-19, GS-23 | Node + Playwright in Docker on a VPS (PLAN §9) |
| Web app + API | `apps/web` | not started | GS-20 → GS-22 | Next.js on Vercel (PLAN §8, §11) |
| CI | `.github/workflows` | not started | GS-02 | typecheck, lint, test, doc gate |

## System diagram

Target shape. Each box shows its status. Change a box when its status changes.

```
                 ┌─────────────────────────────────┐
                 │ packages/engine   [in progress] │  fingerprints + matcher
                 │ pure functions, no I/O          │  ONE engine, used twice
                 └───────┬─────────────────┬───────┘
                         │                 │
   ┌─────────────────────▼──┐   ┌──────────▼───────────────────────────┐
   │ apps/extension         │   │ apps/scanner          [not started]  │
   │ [not started]          │   │ Node + Playwright, Docker, VPS       │
   │ runs in user's browser │   │ page, headers, DNS, TLS, RDAP, ...   │
   │ no server calls        │   │ uses packages/url-safety             │
   └────────────────────────┘   └──────▲───────────────────┬───────────┘
                                       │ claim job          │ save report
   ┌───────────────────────────────────┴───────────────────▼───────────┐
   │ apps/web: Next.js on Vercel (pages + /api)        [not started]   │
   │ report pages, scan requests, fair-use limits, Turnstile           │
   └───────────────────────────────┬───────────────────────────────────┘
                                   │
                         ┌─────────▼──────────┐
                         │ Postgres (Supabase)│  [not started]
                         │ scans = job queue  │
                         └────────────────────┘
```

## Data flow

1. **Extension (no server).** The user clicks the icon. Collectors run in the ISOLATED world and the MAIN world, then build `Signals`. The popup runs `detect(signals, db)` and renders the result.
2. **Website scan.**
   - `POST /api/scans` inserts a `queued` row into `scans`.
   - The scanner claims the row with `FOR UPDATE SKIP LOCKED` and runs the collectors in parallel.
   - It runs `detect()` and the section builders, then saves the report (JSONB) and updates `domain_technologies`.
   - `/site/[domain]` polls `GET /api/scans/:id` until the scan is done.

## Key interfaces

Until code exists, PLAN.md is the source for these. Once code exists, replace each pointer with the real signature and its file path.

| Interface | Defined in | Source today |
|---|---|---|
| `ENGINE_VERSION: string` (equals the engine package version, enforced by a test) | `packages/engine/src/index.ts` | **Real code** (GS-01) |
| `Signals`, `Detection`, `detect()`, `getProbes()` | `packages/engine/src/types.ts` (GS-04) | PLAN §6 |
| `Report` (versioned, one entry per section) | `packages/engine/src/report.ts` (GS-14) | PLAN §8 |
| `normalizeTarget()`, `resolvePublic()`, `safeFetch()` | `packages/url-safety` (GS-13) | PLAN §9 |
| HTTP API | `apps/web/app/api` (GS-21) | PLAN §11 |
| Database tables | `supabase/migrations` (GS-12) | PLAN §10 |

## Environment variables and external services

| Name | Used by | Purpose | Added in |
|---|---|---|---|
| _none yet_ | | | |

## Decisions

Proposed decisions become Decided when their PR merges. Open decisions need the human (H-10 in the work queue).

| ID | Date | Decision | Why | Status |
|---|---|---|---|---|
| D-001 | 2026-12-12 | Product name is **Glimstack**. PLAN.md says "Stacktective". | The repo and README were renamed | Decided. Trademark and domain check still open (H-1) |
| D-002 | 2026-12-10 | One pure engine, used by both the extension and the scanner | Fix a detection once and it's fixed everywhere (PLAN §5) | Decided |
| D-003 | 2026-12-10 | No accounts | Removes auth and personal data (PLAN §1) | Decided |
| D-004 | 2026-12-10 | A Postgres table is the job queue (`SKIP LOCKED`) | No Redis to run (PLAN §5) | Decided |
| D-005 | 2026-12-12 | One branch and one PR per work-queue card, not one per phase | Smaller PRs that an agent can finish. Departs from PLAN §27 branch map | Decided |
| D-006 | 2026-12-12 | The SSRF guard lives in a new `packages/url-safety`, shared by web and scanner | Both need URL checks, and PLAN §15 has no place for shared server code | Proposed (GS-13) |
| D-007 | 2026-12-12 | Fixtures are recorded by `scripts/record-fixture.ts` in Phase 1. The scanner reuses that code in GS-15. | PLAN §6 assumes a scanner `--record` flag, but the scanner doesn't exist until Phase 3 | Proposed (GS-07) |
| D-008 | 2026-12-12 | `Report` type and section builders live in `packages/engine` | They are pure, and web, scanner and extension all need them | Proposed (GS-14, GS-18) |
| D-009 | 2026-12-12 | Screenshots go in a Supabase Storage bucket. The report stores only the path. | Images in JSONB bloat the free database | Proposed (GS-15) |
| D-016 | 2026-12-12 | TypeScript **6.0.x**, not 7 | TS 7 (the native Go compiler) ships only an `unstable/*` JS API. Next.js and WXT still call the TS JS API. Move to 7 once they support it | Proposed (GS-01) |
| D-017 | 2026-12-12 | Biome does not format Markdown | Biome 2.6 pads Markdown tables, so every edit to a doc table would rewrite the whole table | Proposed (GS-01) |
| D-018 | 2026-12-12 | Relative imports keep the `.ts` extension (`allowImportingTsExtensions`). The engine's tsconfig sets `types: []` with lib `es2024` only. | Node 26 runs `.ts` files directly (scripts, scanner) only when imports have extensions. Without DOM or Node types, the "engine is pure" rule is checked by `tsc` | Proposed (GS-01) |
| D-019 | 2026-12-12 | One root `vitest run` with `test.projects: ['packages/*', 'apps/*']` | One command and one report. A package that needs jsdom or plugins adds its own `vitest.config.ts` | Proposed (GS-01) |
| D-020 | 2026-12-12 | Work-queue card IDs are `GS-NN` (was `PR-NN`). GitHub issue titles use `[GS-NN]` too. | `PR-01` was easy to confuse with real pull request numbers like PR #53 | Decided |
| D-015 | 2026-12-12 | The extension ships as a zip on GitHub Releases, installed with **Load unpacked**. No Chrome Web Store for now. | Owner's choice: no store account or review wait, and releases go out right away. Departs from PLAN §7 "Publishing". Store publishing moved to PLAN §19. | Decided |
| D-010 | 2026-12-12 | Engine and extension are open source under GPL-3.0 | Required by the fingerprint license (PLAN §3) | Decided (H-10 #2) |
| D-011 | 2026-12-12 | The whole repo is public under one GPL-3.0 `LICENSE` at the root, SPDX `GPL-3.0-only`. This covers web and scanner too. | Owner's choice. The repo was already public, and one license is simplest | Decided (H-10 #3) |
| D-012 | — | The extension's default mode is on-click | No scary install warning (PLAN §7) | Open: PLAN §22.4 (recommended on-click) |
| D-013 | — | Vibe score wording | | Open: PLAN §22.5 |
| D-014 | — | Critical security details are shown only to verified owners | Responsible disclosure (PLAN §25) | Open: PLAN §22.6 (recommended owners only) |

## Changelog

Newest first. One row per PR.

| Date | Card | Change |
|---|---|---|
| 2026-12-12 | GS-01 | Monorepo skeleton: pnpm 12 workspaces (`packages/*`, `apps/*`), Node 26, TypeScript 6.0.3, Biome 2.6, Vitest 5.1. `@glimstack/engine` stub with `ENGINE_VERSION` and one test. GPL-3.0 `LICENSE` at the root (D-010, D-011 decided). Added D-016 to D-019. README Development section lists the real commands. Renamed card IDs from `PR-NN` to `GS-NN` in every doc and issue title (D-020). |
| 2026-12-12 | docs: zip distribution | Dropped the Chrome Web Store release (D-015). GS-11 is now a zip release with install steps. Removed H-2 and H-7 (issues #3 and #8 closed as not planned). Store publishing listed under future plans (PLAN §19). README rewritten. |
| 2026-12-12 | GS-00 follow-up | Created 45 GitHub issues (35 cards #12–#46, 10 👤 tasks #2–#11) with milestones Day 1 and Day 2 and native blocked-by links. Added the Issue column to the work queue. Project board linked in README. |
| 2026-12-12 | GS-00 | Added CLAUDE.md, AGENTS.md, this file and the work queue. Rewrote README. Added a name banner to PLAN.md. No code. |
