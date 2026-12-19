import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import kitConfig from './kit.config.js';

// Config dédiée aux tests : on ne charge que le plugin SvelteKit ($app…, avec
// la même config que vite.config.js), pas le plugin PWA de vite.config.js qui n'a rien à faire ici.
export default defineConfig({
  plugins: [sveltekit(kitConfig)],
  // Version navigateur de Svelte : sans elle, les tests chargent la version
  // serveur, où les $effect ne s'exécutent jamais (persist.svelte.test.js).
  resolve: { conditions: ['browser'] },
  test: {
    include: ['src/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      include: ['src/lib/**/*.js'],
      exclude: ['src/lib/**/*.test.js']
    }
  }
});
