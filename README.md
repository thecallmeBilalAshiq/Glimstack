<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <img src="docs/assets/hero-light.svg" alt="Glimstack: see what any website is built with" width="100%">
</picture>

<br><br>

[![Live site](https://img.shields.io/badge/live-glimstack.vercel.app-4361ee?style=flat-square&logo=vercel&logoColor=white)](https://glimstack.vercel.app)
[![Release](https://img.shields.io/github/v/release/thecallmeBilalAshiq/Glimstack?style=flat-square&label=extension&color=0fa3a3)](https://github.com/thecallmeBilalAshiq/Glimstack/releases/latest)
[![CI](https://github.com/thecallmeBilalAshiq/Glimstack/actions/workflows/ci.yml/badge.svg)](https://github.com/thecallmeBilalAshiq/Glimstack/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-3b82f6?style=flat-square)](LICENSE)
[![Chrome: Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#install-the-extension)
[![TypeScript: strict](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.base.json)
[![Node 26](https://img.shields.io/badge/Node-26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](.nvmrc)
[![No accounts](https://img.shields.io/badge/accounts-none%20needed-0fa3a3?style=flat-square)](#privacy)

**[Try it live](https://glimstack.vercel.app)** · **[Features](#features)** · **[The report](#the-report-a-to-z)** · **[Install](#install-the-extension)** · **[How it works](#how-it-works)** · **[Deploy it free](docs/deploy-guide.md)**

</div>

<br>

Glimstack shows what any website is built with, and how healthy it is. The **Chrome extension** detects a site's technology stack right on the page, with versions and the evidence behind every detection. The **website** scans any URL in a real browser and returns a full **A–Z report** with an overall **A–F grade**. Free, open source, and no sign-up.

> [!NOTE]
> **Live now.** The website runs at **[glimstack.vercel.app](https://glimstack.vercel.app)** and the extension is out as **[v0.1.0](https://github.com/thecallmeBilalAshiq/Glimstack/releases/latest)**. Everything runs on free plans: see the [free deploy guide](docs/deploy-guide.md). Every part is covered by 590+ tests. Follow along on the [project board](https://github.com/users/thecallmeBilalAshiq/projects/7).

## Features

<table>
<tr>
<td width="50%" valign="top">

### Detect any stack
7,720 technologies, from CMS and frameworks to analytics, CDNs and payments, each with its **version** and the **evidence** that proves it.

</td>
<td width="50%" valign="top">

### Grade the whole site
One **A–F grade** built from security, performance, SEO, privacy and freshness, with the reasons behind every point.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Check security, passively
Leaked keys in page scripts, missing security headers, weak cookies, expired certificates and **known-vulnerable libraries** (via OSV.dev). Critical details go only to the verified owner.

</td>
<td width="50%" valign="top">

### Spot AI-built sites
A **vibe score** shows how strongly a site looks AI-built (Lovable, Bolt, v0 and others), and always lists the clues behind it.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Compare and share
Put your site **side by side** with a competitor, and share a link that unfurls into a clean grade card.

</td>
<td width="50%" valign="top">

### Private by design
The extension runs entirely in your browser. The website needs no account, and never stores data about people.

</td>
</tr>
</table>

## See it in action

<table>
<tr>
<td valign="top" align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/report-dark.png">
  <img src="docs/assets/report-light.png" width="440" alt="A Glimstack report: case file for vercel.com with an overall B grade and five sub-scores">
</picture>
<br><b>The report</b><br>A case file per site, with the grade and its reasons
</td>
<td valign="top" align="center">
<img src="docs/assets/compare-card.png" width="300" alt="Share card comparing vercel.com (B, 87) with netlify.com (C, 68)">
<br><b>Compare mode</b><br>Two sites side by side, ready to share
</td>
<td valign="top" align="center">
<img src="docs/assets/popup.png" width="180" alt="The Glimstack popup listing detected technologies grouped by category, with the vibe score and its clues">
<br><b>The extension</b><br>One click, every technology
</td>
</tr>
</table>

## The report, A to Z

Every scan fills these sections. Each one shows its data, or the exact reason it couldn't be collected.

| | Section | What it tells you |
|:-:|---|---|
| **A** | Technologies | Every detected technology, grouped by category, with version and evidence |
| **B** | Hosting & network | IP addresses, network owner (ASN) and country, IPv6 support |
| **C** | CDN & firewall | Cloudflare, Fastly, CloudFront, Akamai and more, from headers, DNS and detections |
| **D** | DNS | A, AAAA, CNAME, MX, NS, TXT and CAA records |
| **E** | Email setup | Mail provider, SPF and its sending services, DMARC policy |
| **F** | Verified services | SaaS tools proven by DNS verification tokens |
| **G** | SSL / TLS | Issuer, validity, days left, protocol |
| **H** | Security headers | HSTS, CSP, framing, MIME sniffing and more, graded A–F |
| **I** | SEO | Title, description, canonical, headings, hreflang, Open Graph, JSON-LD, sitemap |
| **J** | Performance | Load time, page weight, requests, third-party share, Core Web Vitals |
| **K** | Privacy & trackers | Analytics and ad trackers, cookies set before consent, consent banner |
| **L** | Third parties | Every outside host the page contacted, grouped by company |
| **M** | Domain | Registrar, registration and expiry dates, age |
| **N** | Social & contact | Social profiles and company contact points |
| **O** | Screenshot | An above-the-fold thumbnail |
| **P** | Stack history | Technologies added or removed over time |
| **Q** | Vibe score | How strongly the site shows signs of AI-built code, with its clues |
| **R** | Security check | Passive findings and vulnerable libraries, critical details for owners only |
| **S** | Common errors | Broken links, script errors, accessibility issues, each with a fix tip |

## Install the extension

Glimstack isn't in the Chrome Web Store yet. Each release is a zip you load into Chrome yourself, which takes about a minute.

1. Download `glimstack-<version>.zip` from the [latest release](https://github.com/thecallmeBilalAshiq/Glimstack/releases/latest).
2. Unzip it into a folder you'll keep (for example `Documents/glimstack`). The folder must contain `manifest.json`.
3. Open `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and select that folder.
5. Pin Glimstack from the puzzle-piece menu, then click its icon on any website.

Chrome may show a reminder about developer-mode extensions. That's expected for any extension installed this way. Edge, Brave and other Chromium browsers have the same **Load unpacked** option.

<details>
<summary><b>Update, remove, and auto-detect</b></summary>
<br>

**Update:** download the new zip, delete the old files in your Glimstack folder, unzip the new files into the same folder, then click **Reload** on the Glimstack card in `chrome://extensions`. Keep the same folder so Chrome keeps your settings. There are no automatic updates yet.

**Remove:** click **Remove** on the same card, then delete the folder.

**Auto-detect (optional, off by default):** in the popup, turn on **Detect automatically on every site** to see a technology count on the icon for every page. Chrome asks for access to all sites. Turn it off to give that access back.

</details>

### Own a scanned site?

Critical security findings, such as a leaked secret key, are hidden from the public report. To see them, open `/site/<your-domain>/verify`, get a token, and add the TXT record `glimstack-verify=<token>` at that hostname. While the record exists, the details show in the browser that got the token. Remove the record to lock them again. Everyone else sees only that a critical issue exists, plus your `security.txt` contact if you publish one.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/flow-dark.svg">
  <img src="docs/assets/flow-light.svg" alt="A scan flows from any URL through the SSRF guard into a real browser, then the detection engine, then a graded A to Z report" width="100%">
</picture>

```mermaid
flowchart LR
    subgraph Browser["Your browser"]
        EXT["Chrome extension<br/>WXT + React"]
    end
    subgraph Vercel["Website (Vercel)"]
        WEB["Next.js pages + scan API"]
    end
    subgraph VPS["Scanner (VPS, firewalled)"]
        SCAN["Node + Playwright worker"]
    end
    ENGINE[["Detection engine<br/>pure TypeScript"]]
    DB[("Postgres on Supabase<br/>reports + job queue")]

    EXT -- runs locally --> ENGINE
    SCAN -- runs --> ENGINE
    WEB -- queues scans --> DB
    SCAN -- claims jobs, saves reports --> DB
```

- **One engine, two homes.** The extension and the scanner run the same pure detection engine, so every fix lands in both. It matches pages against the community fingerprints from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer).
- **The extension stays local.** It reads the page you're on, runs the engine in your browser, and shows the result. Its only network request is the current page's own headers.
- **The website uses a real browser.** A scan request joins a Postgres queue. A worker opens the site in Chromium, collects page, DNS, TLS and domain data, and saves the report.
- **Security comes first.** Every URL the server fetches passes an SSRF guard, the scanner sits behind an egress firewall, and everything taken from scanned pages is rendered as plain text.

[REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) explains every part and records every design decision.

## Built with

<p>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-149ECA?style=flat-square&logo=react&logoColor=white">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white">
  <img alt="Playwright" src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white">
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white">
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white">
  <img alt="Biome" src="https://img.shields.io/badge/Biome-60A5FA?style=flat-square&logo=biome&logoColor=white">
  <img alt="pnpm" src="https://img.shields.io/badge/pnpm-F69220?style=flat-square&logo=pnpm&logoColor=white">
</p>

| Part | Choice |
|---|---|
| Extension | WXT + React, Manifest V3 |
| Website and API | Next.js on Vercel, Cloudflare Turnstile |
| Scanner | Node + Playwright in Docker on a VPS |
| Database and queue | Postgres on Supabase |
| Quality | TypeScript strict, Vitest, Biome, CI on every pull request |

## Roadmap

| Phase | Scope | |
|---|---|:-:|
| 0 · Setup | Monorepo, CI, repo guardrails | ✅ |
| 1 · Detection engine | Fingerprints, matchers, resolver, golden tests on 20 real sites | ✅ |
| 2 · Extension | Page collectors, popup, `v0.1.0` zip release | ✅ |
| 3 · Website | Scanner worker, SSRF guard, scan API, A–Z report | ✅ |
| 4 · Growth | Opt-in auto-detect, technology pages, extra report sections | ✅ |
| 5 · Vibe score | How strongly a site looks AI-built, with its clues | ✅ |
| 6 · Security check | Passive checks, vulnerable libraries, owner verification | ✅ |
| 7 · Common errors | Broken links, script errors, accessibility, fix tips | ✅ |
| 8 · Demo kit | Overall grade, compare mode, share card | ✅ |
| **Next** | The Chrome Web Store, a Firefox build, and an always-on scanner server ([PLAN.md §19](PLAN.md#19-future-plans-and-ideas-for-later)) | 🔜 |

## Development

You need **Node 26** (see `.nvmrc`) and **pnpm 12**. Node 25 and later no longer ship Corepack, so install pnpm with npm:

```sh
npm install -g pnpm@12
pnpm install
pnpm typecheck && pnpm lint && pnpm test   # run this before every pull request
```

For the database tests and the website, start the local Postgres first:

```sh
pnpm db:up && pnpm db:migrate
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/postgres
```

<details>
<summary><b>All commands</b></summary>
<br>

| Command | What it does |
|---|---|
| `pnpm typecheck` | Type-checks every workspace package (`tsc`) |
| `pnpm lint` | Biome lint and format check across the repo |
| `pnpm format` | Biome: format files and apply safe lint fixes |
| `pnpm test` | Runs every package's Vitest tests in one run (database tests skip without `DATABASE_URL`) |
| `pnpm build` | Builds every package that has a `build` script (extension, web) |
| `pnpm db:up` | Starts the local Postgres from `compose.yaml` (needs Docker) |
| `pnpm db:migrate` | Applies `supabase/migrations/*.sql` to `DATABASE_URL` (each file once; run again after pulling new migrations) |
| `pnpm --filter @glimstack/extension build` | Builds the extension into `apps/extension/.output/chrome-mv3` for Load unpacked. `dev` runs it with live reload; `zip` makes the release zip |
| `pnpm --filter @glimstack/web dev` | Runs the website locally. Needs `DATABASE_URL`, `IP_HASH_SALT=dev`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA` (Cloudflare's always-pass test keys). Scans stay queued until the scanner runs |
| `pnpm --filter @glimstack/scanner start` | Runs the scanner worker (needs `DATABASE_URL`; optional `SCAN_CONCURRENCY`, `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` for screenshots, `PAGESPEED_API_KEY` for Core Web Vitals) |
| `docker build -f apps/scanner/Dockerfile -t glimstack-scanner .` | Builds the scanner image from the repo root (deploy guide: [`apps/scanner/deploy/README.md`](apps/scanner/deploy/README.md)) |
| `pnpm fingerprints:update <sha>` | Re-pins the fingerprint data to an enthec/webappanalyzer commit (see `packages/engine/fingerprints/SOURCE.md`) |
| `pnpm fixture:record <url> <name>` | Records a real page into `packages/engine/test/fixtures/<name>.signals.json` (needs `pnpm exec playwright install chromium` once) |
| `pnpm test:fixtures --update` | Rewrites the golden `*.expected.json` files. Review that diff by hand before committing |
| `pnpm fixture:vibe [name…]` | Re-records the vibe scorer's labelled sites (trimmed, secrets masked, emails redacted) |
| `pnpm demo:prescan [host…]` | Queues the demo sites and waits until a running scanner finishes them (see [`docs/demo.md`](docs/demo.md)) |

</details>

<details>
<summary><b>Repository layout</b></summary>
<br>

| Path | What |
|---|---|
| `packages/engine` | `@glimstack/engine`: the pure detection engine, section builders, grade, vibe and security analyzers. `detect(signals, db)` returns technologies with evidence |
| `packages/url-safety` | `@glimstack/url-safety`: the SSRF guard. Every URL the server fetches goes through `safeFetch()` |
| `apps/extension` | The Chrome extension (WXT + React) |
| `apps/web` | The website and scan API (Next.js) |
| `apps/scanner` | The scan worker (Node + Playwright), its Dockerfile and deploy kit |
| `supabase/migrations` | Database schema, with row-level security on every table |
| `scripts/` | Fingerprint updater, migrations, fixture recorders, demo pre-scan, and their tests |

</details>

<details>
<summary><b>Working with AI coding agents</b></summary>
<br>

The work is split into small cards (`GS-01`, `GS-02`, …) in [see-this-file-before-start-any-work.md](see-this-file-before-start-any-work.md), each with tasks and "done when" checks, that an agent such as Claude Code, Codex or Cursor can build one at a time:

> Read CLAUDE.md, then do **GS-01** from see-this-file-before-start-any-work.md.

Steps marked 👤 (accounts, DNS, decisions, release tags) are done by a person. Agent rules live in [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md).

</details>

## Documentation

| File | Purpose |
|---|---|
| [PLAN.md](PLAN.md) | The full product spec (written under the project's old name, "Stacktective") |
| [REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) | Living architecture: what is built, every decision, the changelog |
| [see-this-file-before-start-any-work.md](see-this-file-before-start-any-work.md) | The work queue: every card with its tasks and checks |
| [docs/deploy-guide.md](docs/deploy-guide.md) | **Put Glimstack online for free**, step by step: Supabase, Vercel, Cloudflare Turnstile, the scanner, and why each one |
| [docs/demo.md](docs/demo.md) | The 5-minute demo script |

## Contributing

- `main` always works. Every change goes on its own branch and merges through a pull request with green CI.
- Each pull request says `Closes #<issue>` for every card it finishes.
- Commit messages start with `feat:`, `fix:`, `test:`, `docs:` or `chore:`.
- Questions and ideas are welcome in [Discussions](https://github.com/thecallmeBilalAshiq/Glimstack/discussions).

## Privacy

- **Extension:** detection runs on your computer, and nothing is sent anywhere.
- **Website:** no accounts and no cookies needed. IP addresses are stored only as salted hashes, and only to enforce the daily scan limit.
- **Company data only:** Glimstack never collects data about people.

## License

Glimstack is open source under **[GPL-3.0](LICENSE)**: the engine, the extension, the website and the scanner. The engine and extension must be GPL-3.0 because they bundle the community fingerprints from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer); the rest uses the same license to keep things simple. The fingerprint data's source, pinned commit and license are recorded in [`packages/engine/fingerprints/SOURCE.md`](packages/engine/fingerprints/SOURCE.md).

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
<a href="https://github.com/T-A-Y-Y-A-B-A"><img src="https://github.com/metayyabaimtiaz.png?size=200" width="100" alt="Tayyaba Imtiaz"><br><b>Tayyaba Imtiaz</b></a><br>
<sub>@T-A-Y-Y-A-B-A</sub>
</td>
</tr>
</table>

<br>

</div>
