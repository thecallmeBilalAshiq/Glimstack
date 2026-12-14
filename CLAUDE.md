# Glimstack: rules for AI agents

Glimstack is two free products with no accounts: a Chrome extension that detects a website's tech stack, and a website that gives a full A–Z report for any URL. **Status: built, not yet launched.** Every phase (engine, extension, website, scanner, vibe score, security check, common errors, demo kit) is built; deploying and releasing wait on the human's accounts. `REARCHITECT-PLAN.md` explains every part.

## Read first, every task

| File | What it is | When |
|---|---|---|
| `see-this-file-before-start-any-work.md` | **Work queue.** All work as cards `GS-NN` (not pull request numbers): scope, tasks, Done-when, status | Every task. Find your card first. |
| `REARCHITECT-PLAN.md` | **Living architecture.** What is built today, decisions, changelog | Every task. You update it in every PR. |
| `PLAN.md` | **The spec.** Cards cite its sections as §N | When your card cites a § |

**Name:** the product is **Glimstack**. PLAN.md still says "Stacktective", which is the old name. Use Glimstack everywhere: code, UI, package scope `@glimstack/*`, bot User-Agent `GlimstackBot`, DNS verify token `glimstack-verify=`.

## Workflow: one card = one branch = one PR

1. **Pick the card.** Use the one the user names. Otherwise take the first `todo` card whose `Depends on` cards are all `done`.
2. **Branch** from the latest `main`, using the branch name on the card. Set the card's status to `in progress`.
3. **Build the card's scope only.** If you find work outside it, add a new card to the queue (next free number in that phase) and keep going.
4. **Test.** Every new branch, loop, parser, or security check gets a test. Before you finish, `pnpm typecheck && pnpm lint && pnpm test` must pass (after GS-01 exists).
5. **Update `REARCHITECT-PLAN.md` in the same PR. Do this every time, even for a one-line change:**
   - Components table: update the status of what you touched.
   - New package, interface, table, env var, or external service: add it to its section.
   - Any choice that PLAN.md doesn't settle, or any departure from PLAN.md: add a row to Decisions.
   - Add one Changelog row.
6. **Update `README.md`** when setup, commands, or user-facing behavior change.
7. **Update the card.** Tick its tasks, set status `in review`, and link the PR. The PR description says `Closes #<issue>`, using the card's ticket from the Issue column. Status becomes `done` after merge.
8. **Hand over 👤 tasks.** Accounts, payments, DNS, decisions, and release tags belong to the human. List them clearly and stop.

**Done** means every Done-when item on the card is checked **and verified**: you ran the command, saw the test pass, or checked the page. Write down how you verified each one in the PR description.

## Hard rules: security and legal

- **Strangers control two inputs:** the URLs people type into the scanner (SSRF risk) and the content of the pages we scan (XSS risk).
  - Every URL the server fetches goes through `packages/url-safety` (PLAN §9).
  - Render all page-derived data as text, using React escaping only. Render a link only when it is `http:` or `https:`.
- **The extension stays private.** Its only network request is the same-origin header fetch of the current tab (PLAN §7). Its code is public, so it holds no secrets.
- **`packages/engine` is pure:** no I/O and no Node or browser APIs. The extension and the scanner both run it.
- **Security checks are passive** (PLAN §25). Send only requests a normal visitor's browser would send. Store secrets masked, plus a hash. Never store the raw value.
- **Company data only.** Store no data about people (names, personal emails, phone numbers).
- **Licensing:** the engine and extension are GPL-3.0 because they bundle enthec/webappanalyzer fingerprints. Keep its LICENSE and the pinned commit in `packages/engine/fingerprints/SOURCE.md`. Glimstack is independent of Wappalyzer, so use none of its name, logo, or text.
- **The database is server-only.** RLS is on with no public policies. The service key lives only in server environment variables.

## Stack and conventions

- TypeScript strict, pnpm workspaces, Vitest, Biome.
- WXT + React for the extension, Next.js for web, Node + Playwright for the scanner, Supabase Postgres (which is also the job queue).
- **Extension distribution:** a zip on GitHub Releases that users install with Load unpacked (D-015). The Chrome Web Store is a future plan (PLAN §19), so build no store listing or store assets.
- Commands live in the root `package.json` scripts. That file is the source of truth.
- Add a dependency only when the card or PLAN.md names it. Otherwise, record why in REARCHITECT-PLAN.md Decisions.
- Commit messages: `feat:`, `fix:`, `test:`, `docs:`, `chore:`. Squash-merge into `main`. `main` changes only through a PR with green CI.
- A known shortcut gets a code comment: `// shortcut: <limit>, <when to upgrade>`.
