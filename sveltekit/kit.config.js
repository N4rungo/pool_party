import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// Configuration SvelteKit + Svelte, passée au plugin `sveltekit(...)` dans
// vite.config.js (SvelteKit 3 ne lit plus svelte.config.js) et réutilisée par
// eslint.config.js.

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
    pages: 'build',
    assets: 'build',
    fallback: 'index.html', // SPA-like : toute route inconnue retombe sur index.html
    precompress: false,
    strict: true
  }),

  paths: {
    base: process.env.NODE_ENV === 'production' ? '/pool_party' : ''
  }
};

export default config;
