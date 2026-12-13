import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'wxt';

const iconsDir = fileURLToPath(
  new URL('../../packages/engine/fingerprints/upstream/icons/', import.meta.url),
);

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  imports: false, // explicit imports: clearer, and tests need no WXT globals
  manifest: {
    name: 'Glimstack',
    description:
      'See the tech stack of the site you are on. Runs in your browser; nothing is sent to us.',
    // On-click mode (PLAN §7, D-012): no host permissions, so no install warning.
    permissions: ['activeTab', 'scripting', 'storage'],
    // Auto-detect mode (GS-24) asks for these only when the user turns it on in the popup.
    optional_permissions: ['webRequest', 'cookies'],
    optional_host_permissions: ['<all_urls>'],
  },
  zip: { artifactTemplate: 'glimstack-{{version}}.zip' },
  hooks: {
    // Ship the fingerprint icons (D-022) without keeping a second copy in this app.
    'build:publicAssets': (_wxt, files) => {
      for (const name of readdirSync(iconsDir))
        files.push({ absoluteSrc: iconsDir + name, relativeDest: `icons/${name}` });
    },
  },
});
