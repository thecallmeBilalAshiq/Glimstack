# Glimstack demo: 5 minutes

The script from PLAN §23, with the exact clicks. Glimstack answers "what is this site built with, is it
safe, is it broken?" and shows the clue behind every claim.

## The day before (and again the morning of)

1. Start the database, the scanner and the website (locally, or point `DATABASE_URL` at production):
   ```sh
   pnpm db:up && pnpm db:migrate
   DATABASE_URL=… node apps/scanner/src/main.ts                # leave running
   pnpm --filter @glimstack/web build
   DATABASE_URL=… IP_HASH_SALT=… TURNSTILE_SECRET_KEY=… NEXT_PUBLIC_TURNSTILE_SITE_KEY=… \
     pnpm --filter @glimstack/web start                       # production build, not `dev`
   ```
2. Pre-scan the demo sites. It queues them through the same tables the website uses, waits for the
   scanner, and prints each grade. Sites with a report under 24 h old are left alone.
   ```sh
   DATABASE_URL=… SITE_URL=http://localhost:3000 node scripts/demo-prescan.ts
   # or pick the sites: node scripts/demo-prescan.ts astro.build vercel.com netlify.com <ai-built-site> <your-test-site>
   ```
   Every line must start with `ok`. The script exits 1 otherwise: rerun it, or swap the failing site.
   Run it within 24 h of the demo: then every report is cached, loads in milliseconds, and the page
   hides **Rescan**, so nothing can start a slow scan on stage.
3. Install the extension from the release zip (Load unpacked) in the browser you will present from.
4. Open every tab you need, in order (below), and check each one loads.
5. Record the backup video (see "If something fails").

## The demo

| # | Time | Do | Say |
|---|---|---|---|
| 1 | 0:00 | Open `astro.build`, click the Glimstack icon. | "One click: the stack in about a second, each with its clue. It ran in my browser and sent nothing anywhere." Open a technology's **Clues**. |
| 2 | 0:45 | Click **Full report →** (opens `/site/astro.build`). | "Every report is a case file." Point at **Case #…**, the **grade letter** and its five sub-scores; open one **Why**. Scroll to **Stack anatomy**: "Hosting to payments, in five seconds." Scroll a section and its **Verdict** card. |
| 3 | 2:00 | Open the AI-built site's report. | Show the Vibe score with its clues. *(Not shown in reports yet, see "Known gaps".)* |
| 4 | 2:45 | Open your test site's report, section **R. Security check**. | "1 critical issue found. Only the verified owner sees the details." This is the responsible design. |
| 5 | 3:30 | In the report, type a competitor into **Compare with a competitor** → **Compare** (`/compare/vercel.com/netlify.com`). | "Your site against theirs: the better score and anything only one of them uses is highlighted." |
| 6 | 4:15 | Paste a report link into Slack or LinkedIn (or show `/og/vercel.com/netlify.com`). | "Every link shares as a grade card." Close: **"Free, private, open source."** |

## Demo-day safety

- **Cached reports.** Pre-scan within 24 h (above). Report and compare pages then read only the
  database: no site is fetched during the demo.
- **No Wi-Fi?** Run the website and Postgres on your laptop (step 1, local). Pre-scanned reports,
  compare pages and share cards all work offline. Only the extension (step 1 of the demo) needs the
  live site: use the recording for that step.
- **Backup recording.** A full run of the script above, screen-recorded, saved locally (not only in
  the cloud). Switch to it at the first hiccup; don't debug on stage.
- **Don't scan live** on stage. A new scan takes 10–45 s and depends on the target site.
- **Two clean runs.** Do the whole script twice in a row the day before, on the presenting machine.

## Known gaps

- The Vibe score (step 3) is built in the engine (`scoreVibe`) but no report section shows it yet.
- Link previews need the real domain (H-1): `og:image` uses `SITE_URL` in `apps/web/lib/site.ts`.
