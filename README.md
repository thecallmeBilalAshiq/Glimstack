# Glimstack

**Glimstack** is two free tools with no accounts, sign-up, or paid plans:
- a Chrome extension that shows which technologies any website uses
- a website that gives a full A–Z report for any URL

> **Status: planning.** No code yet. The build starts with PR-01 in the [work queue](see-this-file-before-start-any-work.md).

## What it will do

- **Chrome extension.** Click the icon on any site to see its stack: CMS, framework, analytics, CDN, payments and more. Each technology shows its version and the **evidence** for the detection. The extension runs entirely in your browser and sends nothing anywhere.
- **Website.** Paste a URL and get an A–Z report covering:
  - technologies
  - hosting and CDN
  - DNS and email setup
  - SSL
  - security headers
  - SEO
  - trackers
  - domain age
  - a screenshot
  - stack history
- **Next round:**
  - **Vibe score:** how strongly a site looks AI-built
  - a passive **security check**
  - **common errors**, each with a fix tip
  - an overall **A–F grade**
  - **compare mode**

## How it fits together

```
packages/engine  ── one pure detection engine, used in two places
   ├─ apps/extension   runs in the user's browser, no server calls
   └─ apps/scanner     Node + Playwright worker on a VPS
                          ▲ claims jobs        │ saves reports
apps/web (Next.js on Vercel) ──── Postgres (Supabase, also the job queue)
```

[REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) has the details and what is actually built today.

## Docs map

| File | What it's for |
|---|---|
| [PLAN.md](PLAN.md) | Full product spec and roadmap. It was written under the old name "Stacktective". |
| [REARCHITECT-PLAN.md](REARCHITECT-PLAN.md) | Living architecture: what is built, the decisions made, and a changelog. **Updated in every PR.** |
| [see-this-file-before-start-any-work.md](see-this-file-before-start-any-work.md) | Work queue: all the work split into small PRs, with status and "done when" checks |
| [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md) | Rules for AI coding agents |
| [Project board](https://github.com/users/thecallmeBilalAshiq/projects/7) | One GitHub issue per card and 👤 task, with priority, size, phase and the Day 1 / Day 2 milestones |

## Building with an AI agent

Open the repo in Claude Code (or Codex, Cursor and others) and say:

> Read CLAUDE.md, then do **PR-01** from see-this-file-before-start-any-work.md.

After that, say **"do the next PR"**. For each PR, the agent:
- creates the branch
- builds only that card's scope and tests it
- updates `REARCHITECT-PLAN.md` and the card's status

Review and merge each PR before starting the next one that depends on it. Steps marked 👤 (accounts, payments, DNS) are yours to do.

## Tech stack (planned)

| Part | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Monorepo | pnpm workspaces |
| Extension | WXT + React, Manifest V3 |
| Web + API | Next.js on Vercel |
| Database and queue | Supabase Postgres |
| Scanner | Node + Playwright in Docker on a small VPS |
| Tests, lint | Vitest, Biome |
| Bot check, errors | Cloudflare Turnstile, Sentry |

## Develop

Commands arrive with PR-01 (monorepo skeleton). Until then there is nothing to install.

## Contributing

- `main` always works.
- Every change goes on its own branch through a PR with green CI, then gets squash-merged.
- Commit messages: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.

## Privacy

- **Extension:** detection runs on your computer and nothing is sent anywhere.
- **Website:** no accounts and no cookies needed. IP addresses are stored only as salted hashes, and only to enforce the daily scan limit.
- No data about people is collected.

## License

The plan is GPL-3.0 for the engine and extension, because they bundle the community fingerprints from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer). This is not final until decided (PLAN.md §22).

Glimstack is not affiliated with Wappalyzer.
