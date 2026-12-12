import { defineConfig } from 'vitest/config';

// One test run for the whole repo. A package that needs its own setup (jsdom, plugins) adds a vitest.config.ts.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*', 'scripts'],
  },
});
