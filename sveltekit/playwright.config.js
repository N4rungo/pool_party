import { defineConfig } from '@playwright/test';

// Tests de bout en bout : ils pilotent un vrai navigateur sur le site
// buildé (comme en production, sous /pool_party/).
// En CI, le build est déjà fait par l'étape précédente : on ne fait que servir.
const PORT = 4173;
const PAGES_PORT = 4180; // e2e/pwa.spec.js
export const APP_PORT = 4181; // e2e/app-build.spec.js
const serve = `NODE_ENV=production npx vite preview --port ${PORT} --strictPort`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/pool_party/`,
    viewport: { width: 400, height: 860 },
    serviceWorkers: 'block',
    trace: 'off',
    ...(process.env.PW_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } }
      : {})
  },
  webServer: [
    {
      // build de l'appli Android d'abord : vite preview sert .svelte-kit/output,
      // que le dernier build écrase (il doit être celui du site)
      command: process.env.CI
        ? serve
        : `NODE_ENV=production npm run build:app && NODE_ENV=production npm run build && ${serve}`,
      url: `http://localhost:${PORT}/pool_party/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      // Comme l'appli Android (Capacitor), pour e2e/app-build.spec.js.
      // build-app/ est construit avec le site (serveur précédent, ou CI).
      command: `node e2e/app-server.js ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      // Comme GitHub Pages, pour les tests du service worker (e2e/pwa.spec.js).
      // Il répond 404 tant que le build n'a pas produit build/index.html.
      command: `node e2e/ghpages-server.js ${PAGES_PORT}`,
      url: `http://localhost:${PAGES_PORT}/pool_party/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    }
  ]
});
