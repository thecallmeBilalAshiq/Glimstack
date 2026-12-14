# Build from the repo root: docker build -f apps/scanner/Dockerfile -t glimstack-scanner .
# Install with Node 26 (our code runs .ts directly via type stripping), then run on the pinned
# Playwright image, which carries Chromium and its system libraries for exactly playwright 1.66.0.
FROM node:26-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.29.0
COPY . .
RUN pnpm install --frozen-lockfile --prod --filter @glimstack/scanner...

FROM mcr.microsoft.com/playwright:v1.66.0-noble
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
# Root-owned and read-only to the app user: a compromised scan can't rewrite the scanner.
COPY --from=build /app /app
# The ASN data volume (compose.yaml) takes this mount point's owner; Docker would create it root-owned.
RUN mkdir /data && chown pwuser:pwuser /data
USER pwuser
ENV NODE_ENV=production
CMD ["node", "apps/scanner/src/main.ts"]
