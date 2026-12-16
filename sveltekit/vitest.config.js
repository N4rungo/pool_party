import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// Config dédiée aux tests : on ne charge que le plugin SvelteKit (alias $lib,
// $app…), pas le plugin PWA de vite.config.js qui n'a rien à faire ici.
export default defineConfig({
  plugins: [sveltekit()],
  test: {
    include: ['src/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      include: ['src/lib/**/*.js'],
      exclude: ['src/lib/**/*.test.js'],
    },
  },
});
