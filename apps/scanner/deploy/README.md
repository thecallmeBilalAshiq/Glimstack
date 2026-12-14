# Deploying the scanner (GS-23)

The scanner runs on its own VPS (👤 H-8) with nothing else on its network (PLAN §9).

1. Install Docker, clone the repo, and create `apps/scanner/deploy/.env` with `DATABASE_URL` (Supabase,
   👤 H-4) and optionally `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_URL`, `SCAN_CONCURRENCY`.
2. Install the egress firewall as root: `sh apps/scanner/deploy/firewall.sh`. Make it survive reboots
   (`apt install iptables-persistent && netfilter-persistent save`).
3. Start: `docker compose -f apps/scanner/deploy/compose.yaml up -d --build`.
4. **Check the firewall from inside the container** (must print `all checks passed`):
   `docker compose -f apps/scanner/deploy/compose.yaml exec scanner node apps/scanner/src/check-egress.ts`
   It opens raw TCP connections to 169.254.169.254 and private ranges (must fail), to 1.1.1.1 (must
   work), and runs the SSRF table through `safeFetch` (must be refused).
5. Logs: `docker compose -f apps/scanner/deploy/compose.yaml logs -f scanner`.

Limits are in `compose.yaml`: 3 GB memory, 2 CPUs, read-only root, no Linux capabilities, a 60 s stop
grace so running scans finish. Old scans are pruned hourly (latest 5 reports and 5 failures per domain, never under 24 h), screenshots first.
