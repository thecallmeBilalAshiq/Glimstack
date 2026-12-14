# 🚀 How we put Glimstack online, for free

This is the exact way **https://glimstack.vercel.app** was set up. It costs **$0**, needs **no domain**, and takes about **45 minutes**.

> [!CAUTION]
> **Golden rule:** never paste a password, key or database link into GitHub, a chat, or a screenshot.
> They go **only** into Vercel, Supabase, or the `.env` file on your own computer (git ignores it).

---

## 🗺️ The big picture

Glimstack is made of 5 pieces. Each piece lives on a free service:

```mermaid
flowchart LR
    U([👤 Visitor]) --> W
    subgraph Vercel["☁️ Vercel (free)"]
      W[🌐 Website<br/>glimstack.vercel.app]
    end
    subgraph Cloudflare["🛡️ Cloudflare (free)"]
      T[Turnstile<br/>bot check]
    end
    subgraph Supabase["🗄️ Supabase (free)"]
      D[(Database<br/>reports + queue)]
    end
    subgraph Laptop["💻 Your laptop / Oracle (free)"]
      S[🤖 Scanner<br/>real Chrome]
    end
    W -- "are you human?" --> T
    W -- "add scan to queue" --> D
    S -- "take next scan" --> D
    S -- "save report" --> D
    W -- "show report" --> D
    G[📦 GitHub Releases<br/>extension zip] -.-> U
```

| | Service | What it does for us | Why this one |
|---|---|---|---|
| 🌐 | **Vercel** | Hosts the website | Free, made by the Next.js team (our website uses Next.js), and it **updates the site by itself** every time we merge to `main` |
| 🗄️ | **Supabase** | Stores reports and the waiting list of scans | A free, real Postgres database with strong security built in |
| 🛡️ | **Cloudflare Turnstile** | Stops robots spamming the Scan button | Free, private, and most people never see a puzzle |
| 🤖 | **Scanner** (laptop or Oracle) | Opens each site in a real Chrome and writes the report | Needs a real browser and more memory than free web hosts give |
| 📦 | **GitHub Releases** | Holds the Chrome extension zip | Free, and our workflow builds the zip automatically |

### 🔄 What happens when someone presses "Scan"

```mermaid
sequenceDiagram
    autonumber
    actor V as 👤 Visitor
    participant W as 🌐 Website (Vercel)
    participant T as 🛡️ Turnstile
    participant D as 🗄️ Database (Supabase)
    participant S as 🤖 Scanner
    V->>W: types "wordpress.org", presses Scan
    W->>T: is this a human?
    T-->>W: ✅ yes
    W->>D: put the scan in the queue
    W-->>V: "You're #1 in line…"
    S->>D: take the next scan
    S->>S: visit the site in Chrome
    S->>D: save the report
    W-->>V: 🎉 show the A–Z report
```

---

## ✅ Checklist

| # | Step | Where | Time |
|---|---|---|---|
| 1 | [Release the extension](#1--release-the-extension) | GitHub | 2 min |
| 2 | [Make the database](#2--make-the-database) | Supabase | 10 min |
| 3 | [Put the website online](#3--put-the-website-online) | Vercel | 10 min |
| 4 | [Add the bot check](#4--add-the-bot-check) | Cloudflare | 5 min |
| 5 | [Give the website its keys](#5--give-the-website-its-keys) | Vercel | 5 min |
| 6 | [Start the scanner](#6--start-the-scanner) | Laptop / Oracle | 10 min |
| 7 | [Lock `main`](#7--lock-main) | GitHub | 2 min |
| 8 | [Test it](#8--test-it) | Browser | 2 min |

**You need first:** a GitHub account with access to this repo · the repo cloned · **Node 26** + **pnpm 12** · **Docker Desktop** (for the scanner).

**Keep a private note on your computer** to collect these 6 things as you go:

```
📝 My private note (never share)
   1. Supabase database password
   2. Link for Vercel   (ends in :6543/postgres)
   3. Link for scanner  (ends in :5432/postgres)
   4. Turnstile Site Key
   5. Turnstile Secret Key
   6. IP salt (a random value)
```

---

## 1 · Release the extension
**🎯 Goal:** a zip of the Chrome extension anyone can download. **📍 GitHub**

1. Check the version in `apps/extension/package.json` (for example `0.1.0`).
2. In the terminal, inside the Glimstack folder:
   ```bash
   git switch main
   git pull
   git tag v0.1.0
   git push origin v0.1.0
   ```
3. Wait 3 minutes → open the repo's **Releases** page → you see **v0.1.0** with `glimstack-0.1.0.zip`. ✅

> The tag must be `v` + the version, and it must be on `main`, or the release is refused.

---

## 2 · Make the database
**🎯 Goal:** a place to store reports and the scan queue. **📍 supabase.com**

**2a. Create the project**

```
supabase.com → Start your project → Continue with GitHub
   → New project
        Name:      glimstack
        Password:  [Generate a password]  ← 📝 save it in your note (shown only once!)
        Region:    closest to your users
   → Create new project   (wait 1–2 min)
```

**2b. Copy the two links**

Click **Connect** (top of the page) and copy two links into your note:

| Link | Ends with | Used by |
|---|---|---|
| **Transaction pooler** | `:6543/postgres` | 🌐 Vercel (the website) |
| **Session pooler** | `:5432/postgres` | 🤖 the scanner + creating the tables |

In both, replace `[YOUR-PASSWORD]` with your password (no square brackets left).

> [!TIP]
> If the password has `@ # / : ?` in it, the link breaks. Write `@` as `%40`, `#` as `%23`, `/` as `%2F`.
> Easier: generate a new password with only letters and numbers.

**2c. Create the tables (one command)**

1. Create the file `apps/scanner/deploy/.env` with one line (use the **5432** link):
   ```
   DATABASE_URL=postgresql://postgres.xxxx:yourpassword@aws-0-xxxx.pooler.supabase.com:5432/postgres
   ```
   ❌ no spaces around `=` · ❌ no quote marks
2. Run:
   ```bash
   set -a; . apps/scanner/deploy/.env; set +a
   pnpm db:migrate
   ```
3. You see `applied 0001_init.sql, 0002_owner_verification.sql`. ✅
4. In Supabase → **Table Editor** you now see 4 tables: `domains`, `scans`, `domain_technologies`, `domain_verifications`.

> 🔒 Every table has row-level security **on, with no rules**. That means nobody on the internet can read it, only our server. Don't add rules.

**2d. (Optional) Screenshots:** **Storage → New bucket** → name `screenshots`, **Public: off**. Then copy the **service_role** key and **Project URL** from **Project Settings → API Keys** into your note.

---

## 3 · Put the website online
**🎯 Goal:** the website people open. **📍 vercel.com**

```
vercel.com → Sign Up → Continue with GitHub → Hobby (free)
   → Add New… → Project → Glimstack → Import
        Project Name:    glimstack         ← becomes glimstack.vercel.app
        Root Directory:  Edit → apps/web   ← important!
   → Deploy
```

Some pages show errors until Step 5. That's normal. ✅

> Our address `https://glimstack.vercel.app` is written in 3 places: `apps/web/lib/site.ts`, the extension's `Report.tsx`, and the scanner's `SITE_URL`. If the address ever changes, change it there.

---

## 4 · Add the bot check
**🎯 Goal:** robots can't press Scan thousands of times. **📍 dash.cloudflare.com**

```
dash.cloudflare.com → sign up (free)
   → Turnstile → Add widget
        Widget name:  Glimstack
        Hostname:     glimstack.vercel.app   (+ localhost for local testing)
        Mode:         Managed
   → Create
        📝 copy the Site Key    (public, that's fine)
        📝 copy the Secret Key  (keep secret!)
```

---

## 5 · Give the website its keys
**🎯 Goal:** connect the website to the database and the bot check, without putting secrets in the code. **📍 Vercel**

1. Make the IP salt (a random secret) in the terminal, and 📝 save it:
   ```bash
   openssl rand -hex 32
   ```
2. Vercel → your project → **Settings → Environment Variables**. Add these **4**, and tick **Production, Preview and Development** for each:

   | Name (copy exactly) | Value | Type |
   |---|---|---|
   | `DATABASE_URL` | link ending **`:6543`** | 🔒 Secret |
   | `TURNSTILE_SECRET_KEY` | Turnstile **Secret Key** | 🔒 Secret |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile **Site Key** | 🌍 Config (it's public) |
   | `IP_HASH_SALT` | the random value | 🔒 Secret |

3. **Deployments → ⋯ (newest) → Redeploy** → wait for **Ready**. ✅

> **Why `IP_HASH_SALT`?** We never store visitors' IP addresses. We store a scrambled version, only to enforce "20 new scans per day per visitor".

> [!IMPORTANT]
> Vercel only reads variables when it builds. **After every change → Redeploy.**

---

## 6 · Start the scanner
**🎯 Goal:** the worker that actually visits sites and writes reports. Without it, scans wait forever.

Pick one:

| | 💻 **A · Your laptop** | ☁️ **B · Oracle Cloud** |
|---|---|---|
| Cost | Free | Free forever (card only to prove you're real) |
| Runs | Only while the laptop is on | 24/7 |
| Difficulty | Easy | Medium |

**💻 Option A · Laptop (what we use now)**

1. Open **Docker Desktop** and wait until it's running.
2. Add a second line to `apps/scanner/deploy/.env`:
   ```
   SITE_URL=https://glimstack.vercel.app
   ```
3. Start it:
   ```bash
   docker compose -f apps/scanner/deploy/compose.yaml up -d --build
   ```
4. Check it:
   ```bash
   docker compose -f apps/scanner/deploy/compose.yaml logs scanner
   ```
   You see `scanner up: concurrency 3`. ✅

Stop: `docker compose -f apps/scanner/deploy/compose.yaml down` · Start again: same command with `up -d`.

**☁️ Option B · Oracle Always Free (runs 24/7)**

1. Sign up at **oracle.com/cloud/free**.
2. **Create VM instance:** Ubuntu 24.04 · shape **VM.Standard.A1.Flex** (2 OCPU, 12 GB) · download the SSH key.
3. Connect: `ssh -i your-key.key ubuntu@SERVER-IP`
4. On the server:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   git clone https://github.com/thecallmeBilalAshiq/Glimstack.git && cd Glimstack
   nano apps/scanner/deploy/.env      # DATABASE_URL (5432) + SITE_URL · save: Ctrl+O, Enter, Ctrl+X
   sudo sh apps/scanner/deploy/firewall.sh
   sudo docker compose -f apps/scanner/deploy/compose.yaml up -d --build
   sudo docker compose -f apps/scanner/deploy/compose.yaml exec scanner node apps/scanner/src/check-egress.ts
   ```
5. The last line must say **all checks passed**. That proves the scanner can't reach private networks (a safety rule). More: [`apps/scanner/deploy/README.md`](../apps/scanner/deploy/README.md).

> **Optional:** for speed scores (Core Web Vitals), get a free Google **PageSpeed Insights API** key and add `PAGESPEED_API_KEY=...` to the scanner's `.env`.

---

## 7 · Lock `main`
**🎯 Goal:** nobody can break the live site with untested code. **📍 GitHub → Settings**

```
Settings → Rules → Rulesets → New branch ruleset → target: default branch
   ☑ Require a pull request before merging
   ☑ Require status checks:  typecheck, lint, test, audit
                             REARCHITECT-PLAN.md updated
   ☑ Block force pushes
Settings → General → Pull Requests → allow squash merging only
```

---

## 8 · Test it

1. Open **https://glimstack.vercel.app**
2. Type `wordpress.org` → **Scan** → pass the quick bot check.
3. You see **"You're #1 in line"** → **"Scanning…"** → the full report. 🎉

Our first live scan: **wordpress.org → grade B (76/100)**, 17 of 18 sections. (The screenshot section was empty because we skipped Step 2d.)

---

## 🩹 Common mistakes (we made all of these!)

| 😟 What you see | 🤔 Why | 🔧 Fix |
|---|---|---|
| Vercel says `NEXT_PUBLIC_…` "will be exposed" | `NEXT_PUBLIC_` values go to browsers, so they can't be secret | Save it as **Config**. The Site Key is meant to be public |
| The bot check never shows | Wrong name, e.g. `NEXT_TURNSTILE_SITE_KEY` (missing `PUBLIC`) | Vercel can't rename: **delete** it, add `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, **Redeploy** |
| Report pages show **error 500** | `DATABASE_URL` wrong, not ticked for Production, or no redeploy | Paste the **6543** link again, tick all 3 boxes, **Redeploy** |
| "Something went wrong" right after ✅ Success | `IP_HASH_SALT` missing | Add `IP_HASH_SALT`, **Redeploy** |
| `pnpm db:migrate` can't connect | Spaces or quotes after `=`, `[YOUR-PASSWORD]` left in, or `@` in the password | `DATABASE_URL=link` with no spaces or quotes; `@` → `%40` |
| Stuck on **"Scanning…"** forever | Scanner not running, or wrong link in its `.env` | Start it (Step 6), use the **5432** link |
| Changed a variable, nothing happened | Vercel reads variables only at build time | **Redeploy** |
| `EADDRINUSE` when testing locally | Something already uses that port | Use another port, e.g. `--port 3200` |

---

## 📍 Where everything lives

| Thing | Where |
|---|---|
| 🌐 Website | https://glimstack.vercel.app (Vercel project `glimstack`) |
| 🗄️ Database | Supabase project `glimstack` |
| 🛡️ Bot check | Cloudflare → Turnstile → `Glimstack` |
| 🤖 Scanner secrets | `apps/scanner/deploy/.env` on the scanner machine (never committed) |
| 📦 Extension zip | GitHub → Releases |

---

<p align="center">Built with ❤️ by <b>Muhammad Bilal Ashiq</b> and <b>Tayyaba Imtiaz</b></p>
