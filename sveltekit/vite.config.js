import { withPwa } from '@vite-pwa/sveltekit';
import { sveltekit } from '@sveltejs/kit/vite';
import kitConfig, { IS_APP } from './kit.config.js';

const isProd = process.env.NODE_ENV === 'production';
const base = isProd ? '/pool_party' : '';

const define = {
  __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0'),
  // true dans l'appli Android : le code propre au web (service worker) ou à
  // l'appli (bouton retour…) disparaît du build de l'autre cible.
  __NATIVE_APP__: JSON.stringify(IS_APP)
};

/**
 * Appli Android : pas de service worker (les fichiers sont déjà dans l'APK).
 * Le module `virtual:pwa-register`, importé par le layout, devient vide.
 * @type {import('vite').UserConfig}
 */
const appConfig = {
  define,
  plugins: [
    sveltekit(kitConfig),
    {
      name: 'no-pwa',
      resolveId: (id) => (id === 'virtual:pwa-register' ? '\0no-pwa' : undefined),
      load: (id) => (id === '\0no-pwa' ? 'export function registerSW() {}' : undefined)
    }
  ]
};

/** @type {import('vite').UserConfig} */
const webConfig = {
  define,
  // withPwa() ajoute le plugin SvelteKit (avec kit.config.js) et ceux de la PWA :
  // manifeste, service worker Workbox et registerSW.js (branchés dans src/app.html).
  plugins: withPwa(kitConfig, {
    registerType: 'autoUpdate',
    injectRegister: false,
    // Chemins absolus : registerSW.js est chargé par toutes les pages, y compris
    // /pool_party/stats/<id>, où un chemin relatif viserait le mauvais dossier.
    base: `${base}/`,
    scope: `${base}/`,

    manifest: {
      name: 'Pool Party',
      short_name: 'Pool Party',
      description: 'Scores de billard pour soirées',
      theme_color: '#1a472a',
      background_color: '#1a472a',
      display: 'standalone',
      orientation: 'portrait',
      scope: `${base}/`,
      start_url: `${base}/`,
      icons: [
        { src: `${base}/assets/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}/assets/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
        {
          src: `${base}/assets/icons/icon-512-maskable.png`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable'
        }
      ]
    },

    // L'appli est une SPA statique (fallback 404.html d'adapter-static) : le
    // service worker met 404.html en cache, avec une révision qui change à
    // chaque build, et le sert pour toute navigation hors ligne non prérendue.
    kit: { adapterFallback: '404.html', spa: true },

    generateSW: {
      // Nouveau SW prend le contrôle immédiatement (y compris les onglets déjà ouverts).
      skipWaiting: true,
      clientsClaim: true,

      // Tous les fichiers de l'appli : code, styles, images, règles en markdown,
      // et les pages prérendues.
      globPatterns: [
        'client/**/*.{js,css,png,svg,ico,md,webmanifest}',
        'prerendered/**/*.{html,json}'
      ],
      navigateFallbackAllowlist: [new RegExp(`^${base}/`)]
    },

    // En dev, le SW généré utilise importScripts : il doit être « classic ».
    devOptions: {
      enabled: true,
      type: 'classic'
    }
  })
};

export default IS_APP ? appConfig : webConfig;
