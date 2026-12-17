import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import svelteConfig from './svelte.config.js';

export default [
  { ignores: ['build/', '.svelte-kit/', 'coverage/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, __APP_VERSION__: 'readonly' }
    }
  },
  {
    files: ['**/*.svelte', '**/*.svelte.js'],
    languageOptions: { parserOptions: { svelteConfig } }
  },
  {
    rules: {
      // `_` en préfixe = paramètre volontairement ignoré.
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }
      ],

      // {@html} n'affiche que nos propres textes (traductions, règles en markdown),
      // jamais une saisie utilisateur : pas de risque d'injection.
      'svelte/no-at-html-tags': 'off',

      // Désactivées le temps de la refonte, à réactiver page par page :
      // - clés des {#each} : à ajouter lors de la migration aux runes ;
      // - resolve() pour les liens : à adopter avec la mise à jour de SvelteKit.
      'svelte/require-each-key': 'off',
      'svelte/no-navigation-without-resolve': 'off'
    }
  }
];
