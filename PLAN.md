# Stacktective: Build Plan

> **Name update (2026-12-12):** the product is now called **Glimstack**. Wherever this file says "Stacktective", read Glimstack (see REARCHITECT-PLAN.md D-001). The work is split into PRs in `see-this-file-before-start-any-work.md`.

> **Distribution update (2026-12-12):** the extension is **not** published to the Chrome Web Store for now. It ships as a zip on GitHub Releases that people install with **Load unpacked** (§7 "Distribution", REARCHITECT-PLAN.md D-015). Store publishing is a future plan (§19).

> **Name: Stacktective** (stack + detective). Tagline idea: *"Every website has secrets."*
> On 2026-12-10, stacktective.com, .io, .dev and .app were unregistered, the npm and GitHub names were free, and a web search found no exact match.
> Still to do: a trademark search (USPTO and WIPO), and register the domain soon, because it can be taken at any time.

**In one line:** a **100% free** Chrome extension that shows which technologies any website uses, plus a **100% free** website that gives a full A–Z report for any URL. No accounts, no sign-up, no paid plans.

| | |
|---|---|
| Status | Plan, nothing built yet |
| Date | 2026-12-10 |
| Owner | You (solo, learning project) |
| Business model | Totally free for now. Paid plans may come later (see §21). |
| Next round | Vibe score, security check, common errors, demo kit for team leads and CEOs (Part 2, §23–§27) |
| Way of working | Every feature on its own git branch (§27) |

---

## 1. Goals, principles, non-goals

**Goals**
1. **Extension.** Click the icon on any site to see its stack: CMS, framework, analytics, CDN, payments and more, with versions, grouped by category. It works fully on your computer.
2. **Website.** Paste a URL and get an A–Z report: technologies, hosting, DNS, email provider, SSL, security headers, SEO, trackers, domain age, screenshot.
3. **Free for everyone, with no account.**
4. **Learning.** Along the way you learn MV3 extensions, a real detection engine, a job queue and a safe URL fetcher.
5. **Good enough to show to team leads and industry CEOs.** It has to feel unique, not like another Wappalyzer (§23).
6. **Next round:**
   - **Vibe score:** what percent of the site looks AI-built (§24).
   - **Security check:** security issues (§25).
   - **Common errors:** problems a site owner should fix (§26).

**Engineering principles**
1. **One detection engine, used in two places** (the extension and the server), tested with recorded real-site fixtures.
2. **No accounts.** No login, passwords or personal data means much less to build and much less to protect.
3. **Be careful wherever strangers control the input.** Strangers control the URLs people type into the scanner (risk: SSRF) and the content of the pages we scan (risk: XSS).
4. **Free doesn't mean unlimited.** Every scan runs a real browser on your server. Fair-use limits stop one bot from running up your bill.
5. **Boring infrastructure.** Postgres does everything, including the job queue, until a measurement says otherwise.

**Non-goals for now:** see §20.

---

## 2. What Wappalyzer offers (for reference)

Checked 2026-12-10 on wappalyzer.com/pricing and /plus. All prices are USD per month.

| Tier | Price | What it gives |
|---|---|---|
| Free account | $0 | Extension shows technologies; 50 lookups a month; 5 website alerts |
| Plus | $10 | 200 lookups; company and contact info (emails, phones, socials) in the extension |
| Pro | $250 | 5,000 lookups; lead lists filtered by 2 technologies |
| Business | $450 | 5 users, 20,000 lookups and API credits; lead lists on any combination of technologies |
| Enterprise | $850+ | 25+ users, 200,000+ lookups, custom terms |

**How we stand out:**
- Wappalyzer needs an account even for lookups. **We need none.**
- Our free website report goes much further than technologies: DNS, email setup, SSL, security headers, SEO, trackers, domain age.
- **We show the evidence** for each detection ("why we think it's Shopify"). Wappalyzer doesn't.
- We skip contact data about people entirely. It's their riskiest product legally (GDPR/CCPA).

---

## 3. How tech detection actually works

Every technology leaves fingerprints. A detector collects **signals** from a page and matches them against a database of patterns.

| Signal | Example | Tells you |
|---|---|---|
| Meta tag | `<meta name="generator" content="WordPress 6.6">` | WordPress 6.6 |
| Response header | `X-Powered-By: Express`, `Server: cloudflare` | Express, Cloudflare |
| Script URL | `https://cdn.shopify.com/s/...` | Shopify |
| JS global | `window.Shopify`, `window.__NEXT_DATA__`, `jQuery.fn.jquery === "3.7.1"` | Shopify, Next.js, jQuery 3.7.1 |
| Cookie | `_ga`, `_shopify_y`, `PHPSESSID` | Google Analytics, Shopify, PHP |
| DOM | `#__nuxt`, `[data-reactroot]` | Nuxt, React |
| DNS MX | `aspmx.l.google.com` | Google Workspace email |
| DNS TXT | `v=spf1 include:sendgrid.net`, `facebook-domain-verification=…` | SendGrid, Meta Business |
| TLS cert issuer | `Let's Encrypt` | Let's Encrypt |
| Implication | WooCommerce → WordPress → PHP + MySQL | Parts of the stack you can't see directly |

After matching, rules apply:
- `implies`, `excludes` and `requires` add or remove technologies based on others.
- **Confidence:** a weak pattern counts as 50%.
- **Version:** read from a regex capture group.

### Where the patterns come from

Don't write thousands of patterns yourself. **[enthec/webappanalyzer](https://github.com/enthec/webappanalyzer)** describes itself as the continuation of Wappalyzer's open-source fingerprints from before Wappalyzer went private in August 2023.

- It uses the same JSON format and is actively maintained (its last commits were 2026-12-08).
- Layout:
  - `src/technologies/*.json`: the fingerprints
  - `src/categories.json` and `src/groups.json`
  - `src/images/icons/`
  - `schema.json`
- Pattern fields: `url, html, text, css, scripts, scriptSrc, meta, headers, cookies, js, dom, xhr, dns, certIssuer, robots, probe`.
- Rule fields: `implies, excludes, requires, requiresCategory`.
- Pattern syntax: `regex\;version:\1\;confidence:50`. Regexes have no flags and are always case-insensitive.

### What the license means for you

The repo is **GPL-3.0**.
- **Extension:** bundling this data in an extension you distribute means the extension (and the engine inside it) must be published as GPL-3.0 open source. For a free project that's a plus: people trust open-source extensions more.
- **Website server code:** GPL-3.0 has no network clause (that clause is AGPL), so the website's server code doesn't have to be published. You can publish it anyway.
- **Attribution:** keep the LICENSE, the attribution, and the upstream commit hash in the repo.
- **Wappalyzer itself:** never use the Wappalyzer name, logo, UI text, or their current private data. You are not affiliated with them.
- This is not legal advice.

---

## 4. What users get (all free)

| Feature | Fair-use limit | Why there's a limit |
|---|---|---|
| Extension: detect tech on the current tab | Unlimited | Runs on the user's own computer, so it costs you nothing |
| Website A–Z report, already scanned in the last 24 h | Unlimited | Served from the database, so it's cheap |
| Website A–Z report, new scan | 20 per day per IP, plus a Turnstile check | Each scan runs a real browser on your server |
| Evidence for every detection | — | |
| Export a report as JSON or CSV | — | Built in the browser from the report |
| Stack history per site ("added Klaviyo on 3 Mar") | — | Built up from repeated scans |
| "Sites using X" pages per technology | — | Built from scans (Phase 4) |

There are no accounts and no tracking. A user's IP is kept only as a salted hash, and only to enforce the daily limit.

**Coming in the next round, also free:** the Vibe score (§24), the Security check (§25), Common errors (§26), and an overall A–F grade with a compare mode (§23).

---

## 5. Architecture

```
                 ┌───────────────────────────────┐
                 │ packages/engine  (TypeScript) │  fingerprints + matcher
                 │ pure functions, no I/O        │  ONE engine, used twice
                 └───────┬───────────────┬───────┘
                         │               │
     ┌───────────────────▼──┐     ┌──────▼──────────────────────────────┐
     │ Chrome extension     │     │ Scanner worker (Node + Playwright)  │
     │ MV3, runs entirely   │     │ own small VPS, Docker, firewalled   │
     │ in the user's browser│     │ collects page, headers, DNS, TLS,   │
     │ (no server calls)    │     │ RDAP, robots, screenshot            │
     └──────────────────────┘     └──────▲───────────────────┬──────────┘
                                         │ claim job          │ save report
     ┌───────────────────────────────────┴───────────────────▼──────────┐
     │ Web app: Next.js on Vercel (pages + /api)                         │
     │ report pages, scan requests, fair-use limits, Turnstile           │
     └───────────────────────────────┬───────────────────────────────────┘
                                     │
                           ┌─────────▼─────────┐
                           │ Postgres          │  Supabase free tier
                           │ scans = job queue │
                           └───────────────────┘
```

| Decision | Why |
|---|---|
| One engine, two runtimes | The extension and the server collect signals differently, but matching is identical. Fix a false positive once and it's fixed everywhere. |
| The extension never calls the server | Total privacy, and zero server cost however many people install it. Its "Full report →" button is just a link. |
| No accounts | No auth, no passwords, no personal data, no "forgot password" emails. |
| Postgres is the job queue (`FOR UPDATE SKIP LOCKED`) | No Redis or queue service to run. |
| Scanner on its own VPS, not serverless | Headless Chromium is too heavy for serverless functions. It also must sit in a locked-down network (SSRF, §9). |
| Full report saved as JSONB, plus one normalized table | JSONB stores the report as-is. `domain_technologies` powers stack history and the "sites using X" pages. |

---

## 6. Detection engine (`packages/engine`)

The pipeline: **collect signals → match → resolve → report**.

```ts
// Collectors produce this. Every field is optional because the extension
// and the scanner can collect different subsets.
export type Signals = {
  url: string;
  html?: string;                        // capped at 1 MB
  text?: string;                        // visible text, capped
  css?: string;                         // capped
  scripts?: string[];                   // inline script bodies, each capped
  scriptSrc?: string[];
  headers?: Record<string, string>;     // lowercase names
  cookies?: Record<string, string>;
  meta?: Record<string, string[]>;      // lowercase name/property -> contents
  js?: Record<string, string>;          // global path -> String(value); only paths that exist
  dom?: Record<string, DomHit>;         // selector -> what was found
  xhr?: string[];                       // hostnames requested by the page
  dns?: Partial<Record<'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt' | 'soa', string[]>>;
  certIssuer?: string;
  robots?: string;
};

export type Detection = {
  slug: string;
  name: string;
  categories: string[];
  version?: string;
  confidence: number;                   // 0–100
  icon?: string;
  website?: string;
  evidence: string[];                   // e.g. 'header x-powered-by: "Express"'
};

// Collectors don't know about thousands of technologies, so the engine
// tells them which JS globals and DOM selectors to check.
export function getProbes(db: FingerprintDb): { jsPaths: string[]; domSelectors: string[] };

export function detect(signals: Signals, db: FingerprintDb): Detection[];
```

**Steps**
1. **Parse and compile patterns once.** `regex\;version:\1\;confidence:50` becomes `{ re: /regex/i, version: '\1', confidence: 50 }`. Compile on first use and cache.
2. **Match** each field for each technology. An empty pattern means "exists".
3. **Resolve.**
   - Add up confidence per technology, capped at 100.
   - Expand `implies` recursively, guarding against cycles.
   - Apply `excludes`.
   - Drop a technology whose `requires` or `requiresCategory` isn't met.
   - Keep the most specific version.
4. **Report.** Group by `categories.json` and attach evidence.

**Safety**
- Cap input sizes: HTML at 1 MB, each script at 100 KB. This keeps matching fast and limits damage from slow regexes (ReDoS).
- On the server, run `detect()` in a worker thread with a time limit of 3 seconds, and kill it on timeout.
- The `probe` field makes extra HTTP requests. Use it on the server only, and only later.

**Keeping fingerprints up to date**
- `scripts/update-fingerprints.ts` downloads a **pinned commit** of the upstream repo into `packages/engine/fingerprints/`.
- It writes `SOURCE.md` with the repo, commit, date and license, then runs the tests.
- Your own patterns live in `fingerprints/custom/`. They are merged at build time, override upstream, and good ones go back upstream as PRs.

**Tests (Vitest)**
- **Unit tests:** one per matcher type, the pattern parser including every version form (`\1`, `\1?a:b`, `\1?:b`, `foo\1`), and resolution (implies chains, excludes, cycles).
- **Golden fixtures:** `test/fixtures/<site>.signals.json` holds the recorded signals and `<site>.expected.json` holds the expected detections.
  - Record about 20 real sites with the scanner's `--record` flag.
  - Every fingerprint update then shows an exact diff of what changed.

---

## 7. Chrome extension (Manifest V3)

**Tooling:** [WXT](https://wxt.dev). It's built on Vite, handles the MV3 manifest, hot reload and release zips, and gives you a Firefox build later almost for free. The UI is React.

### The big decision: permissions

| Mode | Permissions | Pros | Cons |
|---|---|---|---|
| **On click** (default, v1) | `activeTab`, `scripting`, `storage` | No scary warning at install; runs only when asked | No automatic badge count; HttpOnly cookies and headers need fallbacks |
| **Auto-detect** (opt-in, Phase 4) | optional: `<all_urls>` host access, `webRequest`, `cookies` | Badge with tech count on every page; real response headers; all cookies | Chrome shows "Read and change all your data on all websites" |

**Plan:** ship on-click as the default. Later, a Settings toggle, "Detect automatically on every site", calls `chrome.permissions.request()` for the optional permissions.

### Flow when the user clicks
1. The popup opens and gets the active tab.
2. Two `chrome.scripting.executeScript` calls run in parallel:
   - **ISOLATED world:**
     - HTML (capped), meta tags, script `src`s and inline scripts.
     - DOM probes.
     - `document.cookie`.
     - Third-party hostnames from `performance.getEntriesByType('resource')`.
   - **MAIN world:** JS probes such as `window.jQuery.fn.jquery`. These need the MAIN world because the isolated world can't see the page's globals. The function's return value comes straight back, so no `postMessage` plumbing is needed.
3. **Headers:**
   - In auto mode, use the main-frame headers captured by `webRequest.onHeadersReceived` and saved in `chrome.storage.session`.
   - Otherwise, make one same-origin `fetch(location.href)` from the content script and read its headers.
   - If that fails, show the result without header-based detections.
4. Run `detect(signals, db)` in the popup and render the result.
5. Cache the result in `chrome.storage.session`, keyed by tab and URL.

### MV3 gotchas
- **The service worker dies after about 30 seconds idle.** Keep no global state, and register listeners synchronously at the top level.
- **No remotely hosted code.** Bundle everything, including the fingerprints, and update them through new releases.
- **Everything from the page is untrusted** (titles, versions, header values). Render it as text and never use `innerHTML`.
- **A page can fake its own globals.** Treat detections as hints, never as security decisions.

### Popup UI
- **Header:** domain and favicon, plus a "Full report →" link to `stacktective.com/site/<host>`. Nothing is sent until the user clicks it.
- **Body:** categories, each tech's icon, name and version, and confidence when it's under 100. Clicking a tech shows its evidence.
- **Actions:** Copy as text, Export JSON.
- **Settings:** the auto-detect toggle (Phase 4).

### Distribution: zip + Load unpacked
The extension is **not** in the Chrome Web Store (D-015). Each release is a zip on GitHub Releases.
- **Install:** download the zip and unzip it. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the unzipped folder. Pin the icon.
- **Update:** there are no automatic updates. Download the new zip, replace the folder's files, and click **Reload** on the extension's card. Keep the same folder so Chrome keeps the same extension ID.
- **Release:** pushing a `v*` tag runs a workflow that builds the zip and attaches it to the GitHub release.
- Chrome may show a reminder about developer-mode extensions. That's expected for any extension installed this way.
- The README and the website's `/extension` page carry the same install steps.

---

## 8. Website: the A–Z report

| # | Section | What it shows | Source | v1? |
|---|---|---|---|---|
| A | Technologies | Grouped by category, with versions, confidence, evidence | Engine on the rendered page | ✅ |
| B | Hosting & network | IPs, ASN/provider (AWS, Cloudflare, Hetzner…), country, IPv6 | DNS A/AAAA + a free IP-to-ASN dataset (e.g. iptoasn.com) | ✅ |
| C | CDN / WAF | Cloudflare, Fastly, Akamai, CloudFront… | Headers + CNAME + engine | ✅ |
| D | DNS | A, AAAA, CNAME, MX, NS, TXT, CAA | `node:dns` | ✅ |
| E | Email setup | Provider (Google Workspace, Microsoft 365, Zoho), SPF, DMARC policy, sending services from SPF includes | MX + TXT + `_dmarc` TXT | ✅ |
| F | Verified services | SaaS proven by TXT verification tokens (Google, Meta, Atlassian…) | Engine `dns` patterns + your own list | Later |
| G | SSL/TLS | Issuer, valid from/to, days left, protocol | `node:tls` `getPeerCertificate()` | ✅ |
| H | Security headers | HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, graded A–F | Response headers | ✅ |
| I | SEO | Title, description, canonical, H1s, hreflang, robots meta, Open Graph/Twitter cards, JSON-LD types, robots.txt, sitemap.xml | Rendered DOM + 2 fetches | ✅ |
| J | Performance | Load time, page weight, request count, third-party share; Core Web Vitals later | Playwright; later the Google PageSpeed Insights API (free key, has a quota) | Partly |
| K | Privacy & trackers | Analytics, ads and pixels; cookies set before any consent; consent banner (CMP) present | Engine categories + cookie jar | ✅ |
| L | Third parties | Every external domain the page contacted, grouped by owner | Network log | Later |
| M | Domain | Registrar, created and expiry dates, age | RDAP (the free JSON replacement for WHOIS) | ✅ |
| N | Social & contact | Social profiles, company email and phone shown on the page | `mailto:`, `tel:` and social links | Later |
| O | Screenshot | Above-the-fold thumbnail | Playwright | ✅ |
| P | Stack history | Technologies added or removed, with dates | `domain_technologies` | ✅ |
| Q | Vibe score | How strongly the site shows signs of AI-built code, as a %, with the clues | Engine `scoreVibe()` (§24) | Next round |
| R | Security check | Leaked keys, vulnerable libraries, weak headers and cookies, email-spoofing risk | Passive checks + OSV.dev (§25) | Next round |
| S | Common errors | JS errors, failed requests, broken links, accessibility misses, each with a fix tip | Scanner + axe-core (§26) | Next round |

### Pages

| Route | Purpose |
|---|---|
| `/` | URL box, example sites, "Get the extension" |
| `/site/[domain]` | The report: latest scan, timestamp, **Rescan**, stack history. Indexed by search engines. |
| `/technology/[slug]`, `/category/[slug]` | What the tech is, plus sites using it from your scans (Phase 4). Indexed by search engines. |
| `/extension` | Install link and what the extension does |
| `/privacy`, `/terms` | Say plainly what the website stores (salted IP hashes only) |

**SEO:** pages per site and per technology are how sites like this get most of their traffic. Let search engines index only pages with real content (mark failed or empty scans `noindex`), and publish a sitemap.

---

## 9. Scanner worker (`apps/scanner`)

**The loop**

1. **Claim a job.**
   ```sql
   update scans
      set status = 'running', started_at = now(), attempts = attempts + 1
    where id = (select id from scans
                 where status = 'queued'
                 order by created_at
                 for update skip locked
                 limit 1)
   returning id, domain_id;
   ```
2. **Run the collectors in parallel**, each with its own timeout. A whole scan gets 45 seconds at most.
   - **Page:** Playwright, with a fresh browser context per scan. Collect the main response headers, cookies, HTML, scripts, JS and DOM probes, network hostnames and a screenshot.
   - **DNS, TLS, RDAP, robots.txt, sitemap.xml.**
3. **Run the engine** in a worker thread with a time limit.
4. **Save.** Store the report, upsert `domain_technologies` (which records the stack history), and mark the scan `done`.
   - If one collector fails, save a **partial report** with that section marked unavailable. Don't fail the whole scan.
5. **Reaper.** Every minute, put scans `running` for over 2 minutes back to `queued` if `attempts < 3`, otherwise mark them `failed`.

**Concurrency:** one Chromium process with N contexts. Start with N = 3 on a 4 GB VPS, measure, and adjust.

**Be honest with sites**
- Send a User-Agent that names your scanner and links to a page explaining it, e.g. `StacktectiveBot/1.0 (+https://stacktective.com/bot)`.
- **Don't try to get past bot protection** (Cloudflare challenges and similar). Mark the section "blocked by site" and still return DNS, TLS and header data.
- The extension never has this problem, because it runs in a real user's browser.

### SSRF: the #1 security risk in this project

The website fetches **any URL a stranger types**. Without guards, someone can type `http://169.254.169.254/` (the cloud metadata endpoint, which leaks credentials) or `http://localhost:5432`, and your server attacks itself.

Defend in layers:
1. **Check the input.**
   - Allow only `http` and `https`, on ports 80 and 443.
   - Strip any `user:pass@` part.
   - In v1, reject raw IPs, `localhost`, `*.local`, `*.internal` and single-label hosts.
2. **Resolve the hostname, then check every address.** Reject private and reserved ranges:
   - IPv4: `0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.168/16, 224/4` and above.
   - IPv6: `::1, fc00::/7, fe80::/10, ::ffff:0:0/96`.
   - Use a maintained library (`ipaddr.js`) and don't hand-parse IPs, because decimal and octal tricks exist.
3. **Pin the address and re-check redirects.** Raw fetches connect to the exact IP you checked, which defeats DNS rebinding. Re-check every redirect hop, with at most 5 hops.
4. **Lock down the network.** A headless browser loads subresources and runs JavaScript you don't control, so the steps above are not enough on their own.
   - The scanner VPS has nothing else on its network.
   - Its firewall drops outgoing traffic to private ranges and `169.254.169.254`.
   - The container runs as non-root, with the Chromium sandbox on, memory and time limits, and downloads disabled.
   - Also block private hosts inside `page.route()`. That's an extra layer, but the firewall is the real guarantee.
5. **Set limits:** response size, total time, number of redirects.

**Test** with a table of URLs that must be rejected:
- `http://127.1`
- `http://2130706433`
- `http://[::ffff:127.0.0.1]`
- `http://localtest.me` (resolves to 127.0.0.1)
- `http://169.254.169.254`
- a redirect chain into `10.0.0.1`

Add a few normal sites that must pass.

---

## 10. Data model (Postgres)

Only three tables, because there are no accounts.

```sql
create table domains (
  id          bigint generated always as identity primary key,
  hostname    text not null unique,            -- lowercase, punycode
  created_at  timestamptz not null default now()
);

create table scans (
  id                   uuid primary key default gen_random_uuid(),
  domain_id            bigint not null references domains(id),
  ip_hash              text not null,              -- salted hash, for the daily limit only
  status               text not null default 'queued'
                       check (status in ('queued','running','done','failed')),
  attempts             smallint not null default 0,
  error                text,
  report               jsonb,                      -- the full A–Z report
  engine_version       text,
  fingerprints_version text,
  created_at           timestamptz not null default now(),
  started_at           timestamptz,
  finished_at          timestamptz
);
create index on scans (created_at) where status = 'queued';
create index on scans (domain_id, finished_at desc);
create index on scans (ip_hash, created_at);

-- Current stack per domain. Powers stack history and "sites using X".
create table domain_technologies (
  domain_id     bigint not null references domains(id),
  technology    text not null,                 -- fingerprint slug
  version       text,
  first_seen    timestamptz not null,
  last_seen     timestamptz not null,
  removed_at    timestamptz,                   -- set when a rescan no longer finds it
  primary key (domain_id, technology)
);
create index on domain_technologies (technology) where removed_at is null;
```

**Notes**
- **The daily limit is a `count(*)`** on `scans` for that `ip_hash` in the last 24 hours, using the index. There's no counters table to keep in sync.
- **Every query runs in server code.** RLS is on with no public policies, so the browser can never query tables directly.
- **Old scans:** keep the latest few per domain and delete the rest on a schedule, to stay inside the free database size.

---

## 11. API (internal, used by the website only)

| Endpoint | Protection | Purpose |
|---|---|---|
| `POST /api/scans` `{ url }` | Turnstile + daily limit per IP hash | Returns the cached `{ report }` if a finished scan is under 24 hours old; otherwise `{ scanId }` |
| `GET /api/scans/:id` | — | `{ status, report? }`; the page polls every 1.5 s |

**Conventions**
- Every error has the same shape: `{ "error": { "code", "message" } }`.
- Over the limit returns `429` with `Retry-After`.

There's no public API for now (see §20).

---

## 12. Keeping it free: cost and abuse control

| Risk | Control |
|---|---|
| Bots spamming scans | Cloudflare Turnstile (free) on the scan button, plus 20 new scans per day per IP hash |
| The same popular site scanned repeatedly | 24-hour cache. Anyone gets the cached report instantly, at no cost. |
| Slow or huge sites tying up the scanner | 45-second scan limit, response size caps, a fixed number of concurrent browsers |
| The scanner falling behind | The queue just gets longer and the page shows "you're #N in line". Upgrade the VPS only when that happens often. |
| Database growing past the free tier | Delete old scans on a schedule (§10) |

**Hosting rules to know**
- **Vercel Hobby** (free) is for **non-commercial** use. A free site with no ads and no paid plans fits. If you ever add ads or paid plans, you need Vercel Pro.
- **Supabase free** pauses a project after about a week with no activity. Real traffic keeps it awake.

---

## 13. Security checklist

- [ ] SSRF guards, egress firewall, SSRF test table (§9)
- [ ] Scanned content is treated as hostile: React escaping only, never `dangerouslySetInnerHTML`, links rendered only when they're `http(s):`
- [ ] Extension: page data rendered as text; minimum permissions
- [ ] Turnstile and the per-IP-hash daily limit on new scans
- [ ] RLS on with no public policies; the database key exists only on servers
- [ ] No secrets in the extension bundle (the extension is public code)
- [ ] Chromium sandbox, non-root container, memory and time limits
- [ ] Regex input caps and a worker-thread time limit (ReDoS)
- [ ] Dependabot and `pnpm audit` in CI

---

## 14. Privacy and legal

- **Extension:** detection runs on the user's computer and the extension sends nothing anywhere. Say this in the README and on the `/extension` page, because it's a real selling point.
- **Website:** no accounts and no cookies needed. IPs are stored only as salted hashes for the daily limit. If you want visitor stats, use cookieless analytics (Plausible, Umami), which avoids a cookie banner. Check what your jurisdiction requires.
- **Data:** company-level only. **Don't build a database of people** (personal emails, phones, names). Business contact details printed on a site's own page (like `info@`) can be shown, labelled "found on page".
- **GPL-3.0:** the extension and engine source must be public (§3).

---

## 15. Repo layout and tooling

```
stacktective/
├─ PLAN.md
├─ package.json                 # pnpm workspaces, root scripts
├─ pnpm-workspace.yaml
├─ packages/
│  └─ engine/                   # GPL-3.0
│     ├─ src/                   # types.ts, patterns.ts, match.ts, resolve.ts, index.ts
│     │  └─ analyzers/          # vibe.ts, security.ts, errors.ts (Part 2)
│     ├─ fingerprints/          # upstream copy + custom/ + SOURCE.md
│     └─ test/                  # unit tests + fixtures/
├─ apps/
│  ├─ extension/                # WXT + React, GPL-3.0
│  │  └─ entrypoints/           # popup/, background.ts, collect-isolated.ts, collect-main.ts
│  ├─ web/                      # Next.js: site + /api
│  └─ scanner/                  # Node worker + Playwright + Dockerfile
├─ supabase/migrations/         # SQL from §10
├─ scripts/update-fingerprints.ts
└─ .github/workflows/ci.yml     # typecheck, lint, test on every push
```

**Tooling:**
- TypeScript in strict mode everywhere.
- pnpm workspaces.
- Vitest for tests.
- Biome for lint and format (one tool instead of two).

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript | One language for the engine, extension, web and worker |
| Monorepo | pnpm workspaces | Share the engine without publishing it |
| Extension | WXT + React | MV3 handled, hot reload, store zips, Firefox later |
| Web + API | Next.js on Vercel | Pages and API in one app; server rendering for SEO pages |
| Database | Supabase (Postgres) free tier | Managed Postgres with backups; it's plain Postgres, so no lock-in |
| Queue | A Postgres table | No extra infrastructure |
| Scanner | Node + Playwright in Docker on a VPS | Real Chromium, and network isolation |
| Bot check | Cloudflare Turnstile | Free, no puzzles |
| Errors | Sentry free tier | Covers web and scanner |

---

## 16. Running cost (rough; check current prices)

| Item | Cost |
|---|---|
| Domain | ~$10–15/yr |
| Vercel Hobby | $0 (non-commercial, §12) |
| Supabase free | $0 |
| Scanner VPS (4 GB) | ~$5–15/mo, **the only monthly bill** |
| Turnstile, Sentry | $0 |
| **Total** | **~$5–15/mo**, plus the domain |

---

## 17. Roadmap

Time estimates are guesses for part-time solo work.

### Phase 0: Setup (2–3 days)
- Run the trademark search for "Stacktective" and register stacktective.com (add .dev if you want it).
- `git init`, push to a GitHub repo, and protect `main` (§27).
- Set up the monorepo, CI and the Supabase project.

**Done when:** `pnpm test` runs green in CI.

### Phase 1: Detection engine (1–2 weeks)
- Fingerprint updater, pattern parser, matchers, resolver, `getProbes`.
- Record 20 fixture sites: WordPress, WooCommerce, Shopify, Next.js, Nuxt, Webflow, Wix, Squarespace, Laravel, Django, Rails, Ghost, a plain static site, a big SPA, and others.

**Done when:**
- All fixture tests pass.
- `detect()` takes under 50 ms on a typical page.
- Every detection has evidence.

### Phase 2: Extension (1–2 weeks)
- Isolated and main collectors, grouped popup, evidence view, copy and export, session cache, header fallback.
- Release zip on GitHub Releases, with Load unpacked install steps in the README.

**Done when:**
- The extension installs from the release zip with Load unpacked.
- It's correct on the 20 fixture sites.
- Install asks only for `activeTab`, `scripting` and `storage`.

### Phase 3: Website (2–3 weeks)
- Scanner worker, Docker, VPS and firewall; SSRF guard and its test table.
- Report sections A–E, G–K, M, O, P; `/site/[domain]`; 24-hour cache; Turnstile and the daily limit.

**Done when:**
- A typical public site scans in under 20 seconds.
- The SSRF tests pass.
- A blocked site returns a partial report.
- A failed scan never crashes the worker.

### Phase 4: Growth (2–3 weeks)
- Extension: opt-in auto-detect mode, with a badge count on every page.
- `/technology/*` and `/category/*` pages with "sites using X", plus a sitemap.
- Report sections F, L, N; PageSpeed Insights for Core Web Vitals.

**Done when:** technology pages are indexed and list real sites from your scans.

**Phases 0–3 are a complete product. Phase 4 helps people find it.**

### Phase 5: Vibe score (1–2 weeks), branch `feat/vibe-score`
- `vibe-signals.json` with a scorer in the engine (§24).
- Shown in the extension popup and as report section Q.
- A labelled test set: 30 sites known to be AI-built and 30 known to be hand-built.

**Done when:**
- The test set is labelled correctly at least 80% of the time.
- Every score shows the clues behind it.

### Phase 6: Security check (2–3 weeks), branches `feat/security-secrets`, `feat/security-vulns`, `feat/owner-verify`
- Passive checks, the OSV.dev vulnerable-library lookup, secret masking (§25).
- Owner verification by DNS TXT record; `security.txt` contact.

**Done when:**
- A test page with planted fake keys and an old jQuery gets every issue found, with keys masked.
- Critical details never show without owner verification.
- No check sends a request a normal visitor's browser wouldn't.

### Phase 7: Common errors (1–2 weeks), branch `feat/common-errors`
- JS errors, failed requests, broken links (at most 50 per scan), axe-core accessibility, a fix tip for each error type (§26).

**Done when:** a test page with planted errors gets every one found, each with a fix tip.

### Phase 8: Demo kit (about 1 week, right before you present), branch `feat/demo-kit`
- Case-file look, overall A–F grade, compare mode, share card, pre-scanned demo sites, backup recording (§23).

**Done when:** the 5-minute demo script runs end to end twice in a row without a hiccup.

---

## 18. How we'll know it's working

| Metric | Target to start with |
|---|---|
| Detection accuracy on fixtures | 100% of expected detections, 0 unexpected ones |
| Scan success rate (full or partial report) | ≥ 95% |
| p95 scan time | < 20 s |
| Monthly running cost | ≤ $15 |
| Extension downloads and website visits | Count release zip downloads (GitHub shows them) and site visits. Track clicks on "Full report →". |
| Vibe score accuracy (labelled test set) | ≥ 80% correct label |
| Security check false alarms | 0 wrong "Critical" findings on the test set |

---

## 19. Future plans and ideas for later

None of these are planned. Each would add work, and most would need accounts.

| Idea | What it would need |
|---|---|
| Bulk scan (upload a CSV of domains) | Accounts or a much stricter limit; a job progress page |
| Public API | API keys, so accounts |
| Monitoring and email alerts when a site's stack changes | Accounts, scheduled rescans, an email service |
| Lead lists ("all Shopify sites in Germany") with export | A big dataset: background scanning of a top-sites list such as Tranco, or HTTP Archive's public BigQuery dataset (check its terms and cost) |
| Publish to the Chrome Web Store | The $5 developer account; a name-clash search in the store; a listing with a single-purpose description and a reason for each permission; a privacy policy URL; a 128 px icon, 1280×800 screenshots and a promo tile. Review takes days. Users would then get automatic updates. |
| Firefox build | A WXT build flag. Edge can load the same unpacked build. |
| Donations (GitHub Sponsors, Buy Me a Coffee) | A link. Note that this may count as commercial use for Vercel Hobby. |

---

## 20. Skipped on purpose

Accounts, paid plans, payments, a public API, bulk scans, monitoring, lead lists, people/contact data, email verification, teams, a mobile app, Redis/Kafka/microservices/Kubernetes, Elasticsearch, ML-based detection, multiple languages.

Each one waits for a real reason. "Totally free with no accounts" removes about half the work from the earlier plan.

---

## 21. If you ever add paid plans

Keep these rules so you don't have to redo the design:
1. **Paid features live on the server only.** Extension code is public, so anything "locked" inside it can be unlocked.
2. **Free stays free:** the extension and the single-site report. Charge only for what costs you money: bulk, API, monitoring, lead lists.
3. **Payments:** a Merchant of Record (Paddle, Lemon Squeezy) handles VAT and sales tax worldwide, and works if Stripe isn't available in your country.
4. **Tables to add:** `subscriptions`, `api_keys` (stored hashed), `watchlist`, `webhook_events` (to ignore duplicate webhooks). Also add a `user_id` column on `scans`.
5. **Hosting:** move off Vercel Hobby to Pro, because charging money makes the site commercial.

---

## 22. Decisions you need to make

1. ~~**Name.**~~ Decided: **Stacktective**. Domain registration and trademark search are still open (Phase 0).
2. **Open source:** using the community fingerprints means the engine and extension must be public under GPL-3.0. *Recommendation: yes. It fits a free project.*
3. **Repo visibility:** make the whole repo public (simplest, and good for a free project), or keep the website and scanner private. *Recommendation: all public.*
4. **Default extension mode:** on-click (*recommended*) or auto-detect.
5. **Vibe score wording:** "Vibe score 82%" with the line "how strongly this site shows signs of AI-built code" (*recommended*), or a harder-sounding label like "82% vibe-coded".
6. **Who sees critical security details:** only owners who verify the domain (*recommended*), or everyone.

---

# Part 2: Next round

The goal of the next round is to make Stacktective unique enough to demo to team leads and industry CEOs. Three new features (each on its own branch) plus a demo kit.

---

## 23. Demo-ready: what makes it unique

Wappalyzer, BuiltWith and the others answer "what tech is this?" **Stacktective answers "what tech is this, is it safe, is it broken, and was it built by AI?"**, and shows the proof for every claim.

| Idea | What the audience sees | Why it lands with leaders |
|---|---|---|
| **Detective case file** | Each report is "Case #000123: example.com". Evidence items are "clues", and each section ends with a verdict card. | Memorable, and it matches the name. Nobody else looks like this. |
| **One overall grade, A–F** | A big letter plus 5 sub-scores: Security, Performance, SEO, Privacy, Freshness (how up to date the libraries are). The Vibe score sits beside it, not inside it, because AI-built isn't good or bad. | CEOs read one letter. Tech leads click into the sub-scores. |
| **Stack anatomy diagram** | A layered picture of the stack: Hosting → CDN → Server → Framework → Frontend → Analytics & marketing → Payments | Explains a stack to non-technical people in 5 seconds |
| **Compare mode** | Your site vs a competitor, side by side, with differences highlighted | Every leader wants to know what the competition uses |
| **Proof for everything** | Click any finding to see the exact header, script or DNS record behind it | Wins over technical leads, who distrust black boxes |
| **Share card** | Sharing a report link on LinkedIn or Slack shows a generated image of the grade card | Free distribution |
| **Privacy story** | "The extension never sends anything anywhere. Check the source, it's open." | Trust; a rare claim in this category |

Starting weights for the overall grade (placeholders, tune later): Security 30%, Performance 20%, SEO 20%, Privacy 15%, Freshness 15%.

### 5-minute demo script
1. Open a well-known site and click the extension. The stack appears in about a second, with clues.
2. Click **Full report →** and show the case file and the grade.
3. Open a site built with an AI builder and show the **Vibe score** with its clues.
4. Show the **Security check:** "1 critical issue found. The owner can verify the domain to see it." This shows the responsible design.
5. **Compare** with a competitor.
6. Close with: "Free, private, open source."

**Demo-day safety:**
- Pre-scan the demo sites so reports load instantly.
- Keep a screen recording as backup in case the Wi-Fi fails.

---

## 24. Vibe score: how much of this site looks AI-built?

**What it is:** a 0–100% score for how strongly a site shows signs of being built with AI coding tools (Lovable, Bolt, v0, Replit, Base44, Cursor-style "vibe coding"). It also names the builder when one is identified.

**Be honest about what it measures.** Nobody can see from outside what percent of the code an AI wrote. We can only see **clues**. The UI therefore says:

> **Vibe score: 82%**: strong signs this site was built with AI tools. *Clues: hosted on a Lovable domain, default template title, shadcn/ui + Supabase stack, …*

**Clues and their weight**

| Clue | Examples | Weight |
|---|---|---|
| Builder fingerprint | Hosted on a builder's default subdomain (e.g. `*.lovable.app`, `*.replit.app`, `*.base44.app`); a builder's script, badge or meta tag left in the page | Very strong: on its own it sets the score to at least 80% |
| Template leftovers | Page title still "Vite + React + TS"; default `/vite.svg` favicon; the builder's default meta description or Open Graph image | Strong |
| The "AI default stack" | Vite + React + Tailwind + shadcn/ui (Radix `data-radix-*` attributes, shadcn class strings) + lucide icons + Supabase + sonner toasts, all together | Medium. Plenty of humans use it too, which is why it's never enough alone. |
| Client-only app | An empty `<div id="root">` with all content rendered by JavaScript | Weak |
| Generic AI copy | "Elevate your…", "Seamless…", "Unlock the power of…", emoji-led feature lists, placeholder testimonials | Weak to medium |
| Dev leftovers | Lots of `console.log`, public source maps, `TODO` / "Add your logic here" comments, lorem ipsum | Weak |

**How it works**
- `packages/engine/src/analyzers/vibe.ts`: `scoreVibe(signals, detections) → { score, label, builder?, clues[] }`.
  - It's a pure function, so it runs in both the extension and the website (same rule as §5).
  - Weights and phrase lists live in `vibe-signals.json`, not in code.
- **Verify every builder fingerprint against real sites before shipping it.** Builders change their defaults, so this list needs regular updates, like the tech fingerprints do.
- **Calibrate the weights** on a labelled set:
  - 30 AI-built sites, taken from the builders' public showcase galleries.
  - 30 hand-built sites.
  - Target: at least 80% labelled correctly.

**Fairness**
- Neutral wording. "AI-built" is not shown as bad.
- The clues are always visible.
- A `/contact` path for site owners to report a wrong score.

---

## 25. Security check: finding security issues

**Rule #1: passive only for any site.** We look only at what a normal visitor's browser already receives. The scanner never:
- tries logins or guesses hidden paths;
- sends attack payloads;
- uses a leaked key to query someone's database.

Doing any of that to sites you don't own is illegal in many countries, and it would get the scanner's server banned.

**Passive checks (any site)**

| Check | How | Severity |
|---|---|---|
| Leaked secret keys in the page's JavaScript | Patterns over inline scripts and same-site JS files. Examples: Stripe secret keys `sk_live_…`, AWS keys `AKIA…`, private key blocks `-----BEGIN … PRIVATE KEY-----`, and JWTs whose payload says `"role":"service_role"` (a Supabase admin key) | Critical |
| Keys that are public by design | Supabase anon key, Firebase config, Stripe `pk_…`, Google Maps `AIza…`. Shown as info: "fine if your database rules (RLS) are on" | Info |
| Libraries with known vulnerabilities | Detected name + version → **OSV.dev** (free vulnerability database API) | From the vulnerability's own rating |
| Weak security headers | Section H | Medium / Low |
| Cookies missing `Secure`, `HttpOnly` or `SameSite` | Cookie jar | Medium / Low |
| Mixed content (http files on an https page) | Network log | Medium |
| No HTTPS redirect or no HSTS | Fetch `http://` and check the redirect | Medium |
| Certificate expiring within 14 days | TLS | Medium |
| Email can be spoofed | SPF or DMARC missing, or DMARC `p=none` | Medium |
| Public source maps | The page references a `.map` file and that file is public | Low |
| Third-party scripts without integrity checks (SRI) | Script tags | Low |
| Version leaks | `Server: Apache/2.4.29`, `X-Powered-By: PHP/7.2` | Low |

**Handling findings responsibly**
- **Secrets are always masked**, e.g. `sk_live_••••••••1a2b`. We store only the masked value and a hash, never the real secret.
- **Critical details are shown only to the verified owner:**
  - Everyone else sees "1 critical issue found. The owner can verify to see details", plus the site's `security.txt` contact if it has one, so they can tell the owner.
  - Medium and low findings are shown to everyone, like other public header-check tools do.
- **Owner verification needs no account:**
  1. We give the owner a token.
  2. They add a DNS TXT record `stacktective-verify=<token>`.
  3. We check the DNS record, and the details page opens for anyone holding that token while the record exists.
  - New table: `domain_verifications (domain_id, token_hash, created_at, verified_at)`.
- **Later, for verified owners only:** extra safe checks such as an exposed `/.git/` folder or `.env` file. Report only that they exist, never their contents.

**Where it runs:** on the scanner, because it needs JS files, DNS and OSV calls. The extension shows a "Run security check →" link to the website, so the extension still never makes network calls.

---

## 26. Common errors: what's broken on this site

| Error | How we find it | Fix tip example |
|---|---|---|
| JavaScript errors on load | Playwright `pageerror` + console `error` messages | "This error stops your page's scripts. Check the file and line shown." |
| Failed requests (404 / 5xx files) | Playwright `requestfailed` + status ≥ 400 | "A file your page needs is missing: `/img/logo.png`." |
| Broken links | Check up to 50 links on the page (HEAD, falling back to GET), slowly | "3 links lead to pages that don't exist." |
| Mixed content | Network log + console | "Load this file over https." |
| Accessibility misses | **axe-core**, the standard open-source accessibility checker (MPL-2.0), run in the scanner's browser | "12 images have no alt text, so screen readers can't describe them." |
| Slow page, huge images | Playwright metrics | Framework-aware, e.g. "Next.js: use `next/image`" |
| Long redirect chains | Fetch hops | "http → https → www takes 3 hops. Redirect straight to the final URL." |
| Framework warnings | Console patterns per framework, e.g. React hydration errors | Framework-specific tip |
| SEO basics broken | robots.txt blocking the whole site, sitemap missing, no title | Plain-English fix |

**How it works**
- Error classification lives in `packages/engine/src/analyzers/errors.ts`.
- Collecting errors happens in the scanner.
- Fix tips are a static `fix-tips.json` keyed by error type and framework, so no AI is needed.
- Signals gains three fields: `consoleErrors`, `failedRequests` and `links`.
- The extension could catch page errors later, in auto-detect mode. For now, errors are a website feature.

---

## 27. Working in branches (git workflow)

**The rules**
1. **`main` always works.** Extension releases are tagged and the website deployed **only from `main`**.
2. **Nobody commits directly to `main`.** On GitHub, turn on branch protection: merging requires a pull request with passing CI.
3. **Every feature gets its own branch from the latest `main`:**
   ```bash
   git switch main && git pull
   git switch -c feat/vibe-score
   ```
4. **Small commits with clear messages:** `feat: add vibe signal list`, `fix: mask stripe keys`, `test: add security fixtures`.
5. **Open a draft pull request early.** Vercel builds a **preview URL for every pull request**, so you can show a feature to people before it's merged.
6. **Merge when CI is green and you've tried the preview.** Squash-merge, then delete the branch.
7. **Keep branches short-lived** (days, not weeks). Split big features into several branches.
8. **Tag releases:** `v0.1.0` for the first extension zip release, bumped on every release after that.
9. **Bug fixes** use a `fix/<what>` branch from `main`, with the same flow.

**Branch map**

| Phase | Branch(es) |
|---|---|
| 0 Setup | `chore/setup` |
| 1 Engine | `feat/engine` |
| 2 Extension | `feat/extension` |
| 3 Website | `feat/scanner`, `feat/report-page` |
| 4 Growth | `feat/auto-detect`, `feat/tech-pages` |
| 5 Vibe score | `feat/vibe-score` |
| 6 Security check | `feat/security-secrets`, `feat/security-vulns`, `feat/owner-verify` |
| 7 Common errors | `feat/common-errors` |
| 8 Demo kit | `feat/demo-kit` |

---

## 28. Links for learning as you go

- Chrome extensions (MV3): https://developer.chrome.com/docs/extensions
- `chrome.scripting` (ISOLATED vs MAIN world): https://developer.chrome.com/docs/extensions/reference/api/scripting
- Load an unpacked extension: https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked
- Chrome Web Store policies (for the future store release, §19): https://developer.chrome.com/docs/webstore/program-policies
- WXT: https://wxt.dev
- Fingerprint format: https://github.com/enthec/webappanalyzer
- Playwright: https://playwright.dev
- OWASP SSRF prevention: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
