# Vibe score: where each builder fingerprint was checked

PLAN §24 says every builder fingerprint is checked against real sites before it ships. Builders change their defaults, so re-check these when you update `vibe-signals.json`.

Checked on 2026-12-13 by loading each page with the scanner's collector (`apps/scanner/src/page/collect.ts`).
- **Labelled set:** the sites in `test/vibe-fixtures/labels.json` (builder showcase galleries).
- **HN:** extra sites that makers posted to Hacker News (found with the hn.algolia.com search API). They aren't stored as fixtures.

| Builder | Test in `vibe-signals.json` | Seen on |
|---|---|---|
| Lovable | host `*.lovable.app` | Labelled set: all 8 `lovable-*`. HN: pomoflow-app, mj-mentor, studyrates (`*.lovable.app`) |
| Lovable | script `/__l5e/events.*.js` | All 8 `lovable-*`, pomoflow-app, mj-mentor, studyrates |
| Lovable | script `/lovable-customization.js` | All 8 `lovable-*` (template sites) |
| Lovable | `<aside id="lovable-badge">` ("Edit with Lovable") | pomoflow-app, studyrates |
| Lovable | engine detection `lovable` (upstream fingerprint) | All 8 `lovable-*` |
| Lovable | `meta author = Lovable` | mj-mentor, studyrates |
| Lovable | `meta twitter:site = @Lovable` | studyrates |
| Lovable | `og:image` on `storage.googleapis.com/gpt-engineer-file-uploads/` | lovable-therapist, lovable-food-truck, lovable-real-estate, lovable-florist, mj-mentor, pomoflow-app |
| Bolt | host `*.bolt.host` | HN: cyravo-securebuild-a-9jtc, gemini-real-estate-b-u220, resumpilot-xtlr, sdk-changelog-tracke-y3vn (`*.bolt.host`) |
| Bolt | script `bolt.new/badge.js` | The same 4 sites |
| Bolt | header `x-powered-by: Bolt.new` | The same 4 sites |
| Bolt | `og:image` `bolt.new/static/og_default.png` or `/__bolt/og-image` | resumpilot-xtlr and sdk-changelog-tracke-y3vn (default image), cyravo-securebuild-a-9jtc (`/__bolt/og-image`) |
| v0 | `meta generator = v0.app` / `v0.dev` | v0-img-playground, v0-neon-db-init (`v0.app`), bolt-fluxr (`v0.dev`) |
| v0 | host `v0-*.vercel.app` | v0-img-playground, v0-neon-db-init, v0-sign-in-with-vercel |
| Base44 | host `*.base44.app` | Labelled set: all 5 `base44-*`. HN: mojavesequence, vibe-audit-lab (`*.base44.app`) |
| Base44 | `og:image` or icon on `media.base44.com` | base44-designer-portfolio, base44-fitness-studio, base44-product-landing, base44-nola-soda (icon), mojavesequence, vibe-audit-lab |
| Replit | host `*.replit.app` | HN: word-forge, turkey-trot, sonicscope, complexsystems (`*.replit.app`) |
| Replit | script `i.replit.com/script.js` | turkey-trot |
| Replit | meta description "… built on Replit. Update this description …" | sonicscope |
| Emergent | host `*.emergent.host` | HN: leviathan-colors, healthprice, excel-cleaner-3 (`*.emergent.host`) |
| Emergent | script `assets.emergent.sh/`, meta description "A product of emergent.sh" | leviathan-colors |
| Anything (Create) | host `*.created.app`, script `cdn.created.app/` | HN: book-sharing-platform.created.app |

## Not shipped yet

We couldn't check these on a live site, so they aren't builder clues yet. Add each one once it has been seen on real sites.

| Builder | Candidate | Why it isn't shipped |
|---|---|---|
| Lovable | hosts `*.lovableproject.com` / `*.gptengineer.app`, script `cdn.gpteng.co`, `og:image` `lovable.dev/opengraph-image-*` | Older defaults. We found no live site. (The default description "Lovable Generated Project" is a template-leftover clue instead.) |
| v0 | meta description "Created with v0" | We found no live site. It is a template-leftover clue instead. |
| Base44 | engine detection `base44` (upstream `apple-mobile-web-app-title`) | It didn't fire on any of the 7 Base44 sites. |
| Anything (Create) | `allergy-scanner.created.app` | The app now redirects to createanything.com, so it can't be used as a check. |
| Durable, Wix ADI / Studio AI, Framer AI, Webflow AI, 10Web, Same, Readdy, Mocha, Hostinger Horizons | — | We found no reachable showcase or builder subdomain. Wix, Framer and Webflow also host many hand-designed sites, so their general fingerprints must **not** count as AI (D-row in GS-27). Only an AI-specific marker would count. |
