<div align="center">

# Glimstack

**See what any website is built with.**

A free Chrome extension and website that detect a site's technology stack and give a full A–Z report.<br>
No accounts, no sign-up, no paid plans.

[![Status: pre-alpha](https://img.shields.io/badge/status-pre--alpha-orange)](see-this-file-before-start-any-work.md)
[![Chrome: Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](PLAN.md#7-chrome-extension-manifest-v3)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)

</div>

> [!NOTE]
> **Built, not yet launched.** The extension, the website (scan API, A–Z report, compare mode), the scanner and every report feature are built and tested. Nothing is deployed or released yet: hosting accounts and the first release tag are the next steps. Progress is tracked on the [project board](https://github.com/users/thecallmeBilalAshiq/projects/7).

## Features

| | What you get |
|---|---|
| **Chrome extension** | Click the icon on any site to see its stack: CMS, framework, analytics, CDN, payments and more. Each technology shows its version and the **evidence** for the detection. Detection runs entirely in your browser and sends nothing anywhere. |
| **Website report** | Paste a URL for an A–Z report: technologies, hosting and CDN, DNS and email setup, SSL, security headers, SEO, trackers, domain age, a screenshot, and stack history. |
| **Also in every report** | **Vibe score** (how strongly a site looks AI-built), a passive **security check**, **common errors** with fix tips, an overall **A–F grade**, and **compare mode**. |

## Install the extension

Glimstack is not in the Chrome Web Store. Each release is a zip you load into Chrome yourself.

1. Download `glimstack-<version>.zip` from the [latest release](https://github.com/thecallmeBilalAshiq/Glimstack/releases/latest).
2. Unzip it into a folder you'll keep (for example `Documents/glimstack`). Chrome loads the extension from that folder, and it can't install a `.zip` directly. The folder you pick must contain `manifest.json`.
3. Open `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and select that folder.
5. Pin Glimstack from the puzzle-piece menu, then click its icon on any website.

Chrome may show a reminder about developer-mode extensions. That's expected for any extension installed this way.

**Update:** download the new zip, delete the old files in your Glimstack folder, unzip the new files into the same folder, then click **Reload** on the Glimstack card in `chrome://extensions`. Keep the same folder so Chrome keeps your settings. There are no automatic updates.<br>
**Remove:** click **Remove** on the same card, then delete the folder.

**Auto-detect (optional, off by default):** in the popup, turn on **Detect automatically on every site** to see a tech count on the icon for every page. Chrome asks for access to all sites. Turn it off to give that access back.

Edge, Brave and other Chromium browsers have the same **Load unpacked** option.

## Own a scanned site?

Critical security findings (such as a leaked secret key) are hidden from the public report. To see them, open `/site/<your-domain>/verify`, get a token, and add the TXT record `glimstack-verify=<token>` at that hostname. While the record exists, the details show in the browser that got the token. Remove the record to lock them again. Everyone else sees only that a critical issue exists, plus your `security.txt` contact if you publish one.

## How it works

```
packages/engine  ── one pure detection engine, used in two places
   ├─ apps/extension   runs in the user's browser, no server calls
   └─ apps/scanner     Node + Playwright worker on a VPS
                          ▲ claims jobs        │ saves reports
apps/web (Next.js on Vercel) ──── Postgres (Supabase, also the job queue)
```

- **One engine.** The extension and the scanner share the same detection code, so a fix lands everywhere at once. It matches pages against the community fingerprints from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer).
- **Extension.** It reads the page you're on, runs the engine locally, and shows the result. Its only network request is the current page's own headers.
- **Website.** A scan request goes into a Postgres queue. A worker opens the site in a real browser, collects DNS, TLS, domain and page data, and saves the report.
- **Security first.** Every URL the server fetches passes an SSRF guard, and everything taken from scanned pages is rendered as plain text.

[REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) records what is built today and every design decision.

## Tech stack

| Part | Choice |
|---|---|
| Language | TypeScript (strict) |
| Monorepo | pnpm workspaces |
| Extension | WXT + React, Manifest V3 |
| Web and API | Next.js on Vercel |
| Database and queue | Supabase Postgres |
| Scanner | Node + Playwright in Docker on a VPS |
| Tests and lint | Vitest, Biome |
| Bot check and errors | Cloudflare Turnstile, Sentry |

## Roadmap

| Phase | Scope |
|---|---|
| 0 · Setup ✅ | Monorepo, CI, repo guardrails |
| 1 · Detection engine ✅ | Fingerprints, pattern parser, matchers, resolver, golden tests on 20 real sites |
| 2 · Extension ✅ | Page collectors, popup, `v0.1.0` zip release (tag not pushed yet) |
| 3 · Website ✅ | Scanner worker, SSRF guard, scan API, A–Z report page (not deployed yet) |
| 4 · Growth ✅ | Opt-in auto-detect mode, technology pages, extra report sections |
| 5 · Vibe score ✅ | How strongly a site looks AI-built, with the clues shown |
| 6 · Security check ✅ | Passive checks, vulnerable libraries, owner verification |
| 7 · Common errors ✅ | Broken links, console errors, accessibility, fix tips |
| 8 · Demo kit ✅ | Overall A–F grade, compare mode, share card |

**Future plans:** publishing to the Chrome Web Store (which adds automatic updates) and a Firefox build. See [PLAN.md §19](PLAN.md#19-future-plans-and-ideas-for-later).

## Documentation

| File | Purpose |
|---|---|
| [PLAN.md](PLAN.md) | Full product spec. Written under the old name "Stacktective". |
| [REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) | Living architecture: what is built, decisions, changelog. Updated in every PR. |
| [see-this-file-before-start-any-work.md](see-this-file-before-start-any-work.md) | Work queue: all work as cards (`GS-01`, `GS-02`, …) with tasks and "done when" checks |
| [CLAUDE.md](CLAUDE.md) · [AGENTS.md](AGENTS.md) | Rules for AI coding agents |

## Development

You need **Node 26** (the version in `.nvmrc`) and **pnpm 12**. Node 25 and later no longer ship Corepack, so install pnpm with npm:

```sh
npm install -g pnpm@12
pnpm install
```

| Command | What it does |
|---|---|
| `pnpm typecheck` | Type-checks every workspace package (`tsc`) |
| `pnpm lint` | Biome lint and format check across the repo |
| `pnpm format` | Biome: format files and apply safe lint fixes |
| `pnpm test` | Runs every package's Vitest tests in one run |
| `pnpm build` | Builds every package that has a `build` script (extension, web) |
| `pnpm fingerprints:update <sha>` | Re-pins the fingerprint data to an enthec/webappanalyzer commit (see `packages/engine/fingerprints/SOURCE.md`) |
| `pnpm fixture:record <url> <name>` | Records a real page into `packages/engine/test/fixtures/<name>.signals.json` (needs `pnpm exec playwright install chromium` once) |
| `pnpm db:up` | Starts the local Postgres from `compose.yaml` (needs Docker). Then `export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/postgres` so `pnpm test` runs the schema tests (they skip without it) |
| `pnpm --filter @glimstack/extension build` | Builds the extension into `apps/extension/.output/chrome-mv3` (load it with Load unpacked). `dev` runs it with live reload; `zip` makes the release zip |
| `pnpm --filter @glimstack/web dev` | Runs the website locally. Needs `pnpm db:up && pnpm db:migrate` and `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/postgres IP_HASH_SALT=dev TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA` (Cloudflare's always-pass test keys). Scans stay queued until the scanner runs |
| `pnpm --filter @glimstack/scanner start` | Runs the scanner worker (needs `DATABASE_URL`; optional `SCAN_CONCURRENCY`, `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` for screenshots, `PAGESPEED_API_KEY` for Core Web Vitals) |
| `docker build -f apps/scanner/Dockerfile -t glimstack-scanner .` | Builds the scanner image from the repo root |
| `pnpm db:migrate` | Applies `supabase/migrations/*.sql` to `DATABASE_URL` (each file once; run it again after pulling new migrations) |
| `pnpm fixture:vibe [name…]` | Re-records the vibe scorer's labelled sites into `packages/engine/test/vibe-fixtures/` (trimmed, secrets masked, emails redacted) |
| `pnpm demo:prescan [host…]` | Queues the demo sites and waits until a running scanner finishes them (see `docs/demo.md` for the 5-minute demo) |
| `pnpm test:fixtures --update` | Rewrites the golden `*.expected.json` files. Review that diff by hand before committing |

Before you open a PR, run `pnpm typecheck && pnpm lint && pnpm test`.

Layout:

| Path | What |
|---|---|
| `packages/engine` | `@glimstack/engine`: the pure detection engine. `detect(signals, db)` → technologies with evidence. Data entry: `@glimstack/engine/fingerprints` |
| `packages/url-safety` | `@glimstack/url-safety`: the SSRF guard. Every URL the server fetches goes through `safeFetch()` |
| `scripts/` | `update-fingerprints`, `db-migrate`, `record-fixture`, `record-vibe-fixture`, `demo-prescan`, shared `lib/`, and their tests |
| `apps/*` | `extension` (WXT + React), `web` (Next.js), `scanner` (Node + Playwright) |

How each part works, and why, is explained in [REARCHITECT-PLAN.md](REARCHITECT-PLAN.md).

The work is split into small cards (`GS-01`, `GS-02`, …), one pull request each, that an AI coding agent (Claude Code, Codex, Cursor) can build one at a time:

> Read CLAUDE.md, then do **GS-01** from see-this-file-before-start-any-work.md.

After that, ask for **"the next card"**. Review and merge each PR before starting one that depends on it. Steps marked 👤 (accounts, DNS, decisions, release tags) are done by a person.

## Contributing

- `main` always works. Every change goes on its own branch and merges through a PR with green CI.
- One work-queue card per PR, or a batch of finished cards in one PR (D-021). The PR description says `Closes #<issue>` for each card.
- Commit messages: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
- Questions and ideas go in [Discussions](https://github.com/thecallmeBilalAshiq/Glimstack/discussions).

## Privacy

- **Extension:** detection runs on your computer, and nothing is sent anywhere.
- **Website:** no accounts and no cookies needed. IP addresses are stored only as salted hashes, and only to enforce the daily scan limit.
- Glimstack collects company-level data only, never data about people.

## License

All of Glimstack is open source under **[GPL-3.0](LICENSE)**: the engine, the extension, the website and the scanner. The engine and extension must be GPL-3.0 because they bundle the community fingerprints from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer). The rest uses the same license to keep things simple.

The fingerprint data's source, pinned commit and license are recorded in [`packages/engine/fingerprints/SOURCE.md`](packages/engine/fingerprints/SOURCE.md).

Glimstack is an independent project and is not affiliated with Wappalyzer.


## 👩‍💻 Developers

<div align="center">

<table>
<tr>
<td align="center" width="220">
<a href="https://github.com/thecallmeBilalAshiq"><img src="https://github.com/thecallmeBilalAshiq.png?size=200" width="100" alt="Muhammad Bilal Ashiq"><br><b>Muhammad Bilal Ashiq</b></a><br>
<sub>@thecallmeBilalAshiq</sub>
</td>
<td align="center" width="220">
<a href="https://github.com/T-A-Y-Y-A-B-A"><img src="https://github.com/T-A-Y-Y-A-B-A.png?size=200" width="100" alt="Tayyaba Imtiaz"><br><b>Tayyaba Imtiaz</b></a><br>
<sub>@T-A-Y-Y-A-B-A</sub>
</td>
</tr>
</table>

<br>
