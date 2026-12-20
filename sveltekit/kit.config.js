import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// Configuration SvelteKit + Svelte, passée au plugin `sveltekit(...)` dans
// vite.config.js (SvelteKit 3 ne lit plus svelte.config.js) et réutilisée par
// eslint.config.js.
//
// Deux cibles de build :
//   - le site (PWA) sur GitHub Pages, servi sous /pool_party : `npm run build` → build/ ;
//   - l'appli Android (Capacitor), servie depuis la racine, sans service worker :
//     `npm run build:app` (vite build --mode app) → build-app/, que Capacitor embarque.
const argv = process.argv;
export const IS_APP =
  process.env.BUILD_TARGET === 'app' ||
  argv.includes('--mode=app') ||
  argv[argv.indexOf('--mode') + 1] === 'app';
// Transmis aux processus lancés par le build (prérendu), qui n'ont pas --mode.
if (IS_APP) process.env.BUILD_TARGET = 'app';
const OUT = IS_APP ? 'build-app' : 'build';

/** @type {import('@sveltejs/kit/vite').Config} */
const config = {
  preprocess: vitePreprocess(),

  compilerOptions: {
    // Tout le projet est en runes (Svelte 5) : un fichier en ancienne syntaxe
    // (export let, $:, on:click…) est refusé à la compilation. Les librairies
    // de node_modules gardent leur propre mode.
    runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
  },

  // adapter-static : génère un site statique pur (pas besoin de Node sur le serveur).
  // Compatible GitHub Pages, Netlify, Vercel statique, Capacitor, etc.
  adapter: adapter({
    pages: OUT,
    assets: OUT,
    // Page de secours de la SPA. GitHub Pages sert 404.html pour toute URL
    // inconnue : un lien profond (ex. /stats/<id>, jamais prérendu) ouvert
    // sans service worker démarre donc quand même l'appli.
    fallback: '404.html',
    precompress: false,
    strict: true
  }),

  prerender: {
    handleHttpError: ({ path, message }) => {
      // Le manifeste de la PWA n'existe pas dans l'appli (pas de plugin PWA).
      if (IS_APP && path === '/manifest.webmanifest') return;
      throw new Error(message);
    }
  },

  paths: {
    base: process.env.NODE_ENV === 'production' && !IS_APP ? '/pool_party' : ''
  }
};

export default config;
