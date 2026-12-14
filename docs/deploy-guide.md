# Putting Glimstack online, for free

This guide shows how Glimstack runs on the internet **without paying anything**. Follow it step by step. Every step says **what** to do and **why** we use that service.

It is written from the real setup of https://glimstack.vercel.app, including the mistakes we made along the way (see [Common mistakes](#common-mistakes)).

> **Golden rule:** never paste a password, key or database link into GitHub, a chat, or a screenshot. They go only into Vercel, Supabase, or the `.env` file on your own computer (git ignores it).

---

## The big picture

Glimstack has four moving parts. Each one runs on a free service:

| Part | What it does | Where it runs | Why this service |
|---|---|---|---|
| **Website** | The pages people visit, and the "scan" button | **Vercel** | Free for hobby projects, made by the creators of Next.js (which our website uses), and it re-publishes the site automatically every time we merge to `main`. |
| **Database** | Stores the reports, and the waiting list (queue) of scans | **Supabase** | A free, real Postgres database with good security built in. Our tables lock everything down so only our server can read them. |
| **Bot protection** | Stops robots from spamming the scan button | **Cloudflare Turnstile** | Free, private (no tracking, no picture puzzles for most people), and quick to set up. |
| **Scanner** | Opens each website in a real browser and writes the report | **Your laptop** (Docker), or a free **Oracle Cloud** server | The scanner needs a real Chrome browser and more memory than free website hosts allow, so it runs on a machine we control. |
| **Extension download** | The Chrome extension zip | **GitHub Releases** | Free, and our release workflow builds and attaches the zip automatically. |

**How a scan travels:** someone types a site → the **website** (Vercel) checks they're human (**Turnstile**) → puts the scan in the **queue** (Supabase) → the **scanner** picks it up, visits the site, and saves the report back → the website shows it.

---

## Before you start

You need:

- A **GitHub** account with access to this repository.
- **Node 26** and **pnpm 12** on your computer (see the README's Development section), and the repo cloned.
- **Docker Desktop** if the scanner will run on your laptop.

Keep a private note (on your own computer) for the values you'll collect: a database password, two database links, two Turnstile keys.

---

## Step 1 · Release the Chrome extension (GitHub, 2 minutes)

**Why:** this publishes the extension zip that anyone can download and install.

1. Make sure the version in `apps/extension/package.json` is the one you want to release (for example `0.1.0`).
2. In your terminal, in the Glimstack folder:
   ```
   git switch main
   git pull
   git tag v0.1.0
   git push origin v0.1.0
   ```
3. Wait about 3 minutes, then open the repo's **Releases** page. You should see **v0.1.0** with `glimstack-0.1.0.zip` attached.

The tag name must match the version (`v` + version), and the tag must be on `main`, or the release workflow refuses to publish.

---

## Step 2 · The database (Supabase, 10 minutes)

**Why:** every report and every waiting scan is stored here.

### 2a. Create the project
1. Go to **supabase.com** → **Start your project** → **Continue with GitHub**.
2. If asked for an organization, give any name and choose the **Free** plan.
3. Click **New project**:
   - **Name:** `glimstack`
   - **Database password:** click **Generate a password** and **save it in your note**. Supabase never shows it again.
   - **Region:** the one closest to your users.
4. Click **Create new project** and wait 1–2 minutes.

### 2b. Copy the two database links
1. At the top of the project, click **Connect**.
2. Find the connection strings (URI). Copy both of these into your note:
   - **Transaction pooler**, which ends in **`:6543/postgres`** → this one is **for Vercel**.
   - **Session pooler**, which ends in **`:5432/postgres`** → this one is **for the scanner** and for creating tables.
3. In both links, replace `[YOUR-PASSWORD]` with your password, and remove the square brackets.
4. **If your password has special characters** (like `@`, `#`, `/`, `:` or `?`), they must be written in "URL code" inside the link. For example `@` becomes `%40`, `#` becomes `%23`, `/` becomes `%2F`. If unsure, generate a new password with only letters and numbers.

### 2c. Create the tables (one command)
1. Create the file `apps/scanner/deploy/.env` (it starts with a dot) with one line, using your **Session pooler** link (port 5432):
   ```
   DATABASE_URL=postgresql://postgres.xxxx:yourpassword@aws-0-xxxx.pooler.supabase.com:5432/postgres
   ```
   No spaces around `=`, no quote marks.
2. In the terminal, from the Glimstack folder:
   ```
   set -a; . apps/scanner/deploy/.env; set +a
   pnpm db:migrate
   ```
3. You should see `applied 0001_init.sql, 0002_owner_verification.sql`.
4. Check it in Supabase: **Table Editor** shows 4 tables: `domains`, `scans`, `domain_technologies`, `domain_verifications`.

Every table has **row-level security turned on with no rules**, which means nobody can read the data from the internet with a public key. Only our server, with the full database link, can. Don't add policies.

### 2d. Screenshot storage (optional)
Only needed if you want report screenshots (section O):
1. **Storage** → **New bucket** → name `screenshots`, **Public bucket: off** → **Create**.
2. **Project Settings → API Keys**: copy the **service_role** key and the **Project URL** into your note. The service_role key is a master key: keep it secret.

---

## Step 3 · The website (Vercel, 10 minutes)

**Why:** this is what people open in their browser.

1. Go to **vercel.com** → **Sign Up** → **Continue with GitHub** → choose **Hobby** (free).
2. **Add New… → Project** → find **Glimstack** → **Import**.
3. Before deploying:
   - **Project Name:** `glimstack` (this becomes the free address `glimstack.vercel.app`).
   - **Root Directory:** click **Edit** and choose **`apps/web`**.
4. Click **Deploy**. The first deploy may show errors on database pages until Step 5 is done. That's expected.
5. Your address appears on the project page (for us: **https://glimstack.vercel.app**). This address is written once in the code (`apps/web/lib/site.ts`, the extension's `Report.tsx`, and the scanner's `SITE_URL`). If it ever changes, change it there.

---

## Step 4 · Bot protection (Cloudflare Turnstile, 5 minutes)

**Why:** without it, a robot could press "scan" thousands of times.

1. Go to **dash.cloudflare.com** and create a free account.
2. In the left menu: **Turnstile** → **Add widget**.
   - **Widget name:** `Glimstack`
   - **Hostname:** your Vercel address, for example `glimstack.vercel.app` (add `localhost` too if you test locally)
   - **Widget mode:** **Managed**
3. Click **Create**. Copy the **Site Key** and the **Secret Key** into your note.

The **Site Key** is public by design (every page that shows the widget contains it). The **Secret Key** must stay secret.

---

## Step 5 · Connect the website to everything (Vercel settings, 5 minutes)

**Why:** the website needs the database link and the Turnstile keys, and these must never be in the code.

1. Make a random secret for hashing visitor IPs. In the terminal:
   ```
   openssl rand -hex 32
   ```
   Copy the output.
2. In Vercel: your project → **Settings** → **Environment Variables**. Add these **four**, ticking **all environments** (Production, Preview, Development) for each:

   | Key (copy exactly) | Value | Type |
   |---|---|---|
   | `DATABASE_URL` | the **Transaction pooler** link (port **6543**) | Secret |
   | `TURNSTILE_SECRET_KEY` | Turnstile **Secret Key** | Secret |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile **Site Key** | Config (not secret) |
   | `IP_HASH_SALT` | the random value from part 1 | Secret |

3. **Deployments** → **⋯** on the newest one → **Redeploy**. Wait until it says **Ready**.
4. Open your address. The home page loads, and `/site/example.com` shows a "Scan now" button.

**Why `IP_HASH_SALT`:** we never store visitors' IP addresses. We store a scrambled version (a "salted hash") only to enforce the limit of 20 new scans per day per visitor.

---

## Step 6 · The scanner

**Why:** the website only puts scans in a queue. The scanner does the real work. Choose **A** (easiest) or **B** (always on).

### Option A · On your laptop (free, no card)
1. Open **Docker Desktop** and wait until it says it's running.
2. Add one more line to `apps/scanner/deploy/.env` (from Step 2c):
   ```
   SITE_URL=https://glimstack.vercel.app
   ```
3. Start the scanner:
   ```
   docker compose -f apps/scanner/deploy/compose.yaml up -d --build
   ```
4. Check it: `docker compose -f apps/scanner/deploy/compose.yaml logs scanner` should say `scanner up: concurrency 3`.
5. Scans run while your laptop is on and Docker is running. To stop: `docker compose -f apps/scanner/deploy/compose.yaml down`. To start again: `... up -d`.

### Option B · On a free Oracle Cloud server (runs 24/7)
Oracle's **Always Free** server is free forever. Oracle asks for a card only to check you're a real person.
1. Sign up at **oracle.com/cloud/free**.
2. **Create a VM instance**: image **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** with 2 OCPU and 12 GB memory, and download the SSH key it offers.
3. Connect: `ssh -i your-key.key ubuntu@SERVER-IP`
4. On the server:
   ```
   curl -fsSL https://get.docker.com | sudo sh
   git clone https://github.com/thecallmeBilalAshiq/Glimstack.git && cd Glimstack
   nano apps/scanner/deploy/.env      # add DATABASE_URL (port 5432) and SITE_URL, save with Ctrl+O, Enter, Ctrl+X
   sudo sh apps/scanner/deploy/firewall.sh
   sudo docker compose -f apps/scanner/deploy/compose.yaml up -d --build
   sudo docker compose -f apps/scanner/deploy/compose.yaml exec scanner node apps/scanner/src/check-egress.ts
   ```
5. The last command must print **all checks passed**. That proves the scanner can't reach private networks (an important safety rule). More detail: [`apps/scanner/deploy/README.md`](../apps/scanner/deploy/README.md).

**Optional:** for Core Web Vitals in reports, create a free Google Cloud API key with the **PageSpeed Insights API** enabled and add `PAGESPEED_API_KEY=...` to the scanner's `.env`.

---

## Step 7 · Protect `main` (GitHub, 2 minutes)

**Why:** so nobody (including us) can break the live site by pushing untested code.

1. Repo → **Settings → Rules → Rulesets → New branch ruleset**, target the default branch, and turn on:
   - **Require a pull request before merging**
   - **Require status checks to pass:** `typecheck, lint, test, audit` and `REARCHITECT-PLAN.md updated`
   - **Block force pushes**
2. **Settings → General → Pull Requests:** allow **squash merging** only.

---

## Step 8 · Test it

1. Open your website, type `wordpress.org`, press **Scan**, pass the quick bot check.
2. You'll see "You're #1 in line", then "Scanning…", then the full A–Z report with a grade, usually in under a minute.

Our first live scan (wordpress.org) finished with 17 of 18 sections and grade **B (76/100)**. The only missing section was the screenshot, because storage (Step 2d) was skipped.

---

## Common mistakes

These all happened during our own setup:

| What you see | Why | Fix |
|---|---|---|
| Vercel won't let you save `NEXT_PUBLIC_…` as a secret | Anything starting with `NEXT_PUBLIC_` is shown to browsers, so it can't be secret | Save `NEXT_PUBLIC_TURNSTILE_SITE_KEY` as **Config**. The Site Key is meant to be public |
| The bot check never appears | The variable name is wrong (for example `NEXT_TURNSTILE_SITE_KEY`, missing `PUBLIC`) | Vercel can't rename a variable: **delete it** and add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` again, then **Redeploy** |
| Report pages show error 500 | `DATABASE_URL` is wrong, not ticked for Production, or the site wasn't redeployed | Paste the **6543** link again, tick all environments, **Redeploy** |
| "Something went wrong" right after "Success!" on the bot check | `IP_HASH_SALT` is missing or misnamed | Add `IP_HASH_SALT` exactly, then **Redeploy** |
| `pnpm db:migrate` can't connect | Spaces or quote marks after `=`, `[YOUR-PASSWORD]` left in, or special characters in the password | Write `DATABASE_URL=link` with no spaces or quotes, and URL-encode special characters (`@` → `%40`) |
| Scans stay "Scanning…" forever | The scanner isn't running, or its `.env` uses the wrong link | Start it (Step 6) and use the **5432** link in its `.env` |
| You changed a variable but nothing changed | Vercel only reads variables when it builds | **Deployments → ⋯ → Redeploy** after every change |

---

## Where things live

| Thing | Where |
|---|---|
| Website | https://glimstack.vercel.app (Vercel project `glimstack`) |
| Database | Supabase project `glimstack` |
| Bot protection | Cloudflare dashboard → Turnstile → `Glimstack` |
| Scanner secrets | `apps/scanner/deploy/.env` on the machine running the scanner (never committed) |
| Extension downloads | GitHub → Releases |

Built by **Muhammad Bilal Ashiq** and **Tayyaba Imtiaz**.
