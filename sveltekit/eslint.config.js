import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import kitConfig from './kit.config.js';

export default [
  {
    ignores: [
      'build/',
      'build-app/',
      'android/',
      '.svelte-kit/',
      'coverage/',
      'playwright-report/',
      'test-results/'
    ]
  },
  js.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        __APP_VERSION__: 'readonly',
        __NATIVE_APP__: 'readonly'
      }
    }
  },
  {
    files: ['**/*.svelte', '**/*.svelte.js'],
    languageOptions: {
      parserOptions: { svelteConfig: { compilerOptions: kitConfig.compilerOptions } }
    }
  },
  {
    // Tests compilés avec les runes (le plugin ne les reconnaît pas à ce nom).
    files: ['**/*.svelte.test.js'],
    languageOptions: { globals: { $state: 'readonly', $effect: 'readonly' } }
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

      // Désactivée le temps de la refonte : clés des {#each}, à ajouter page par page.
      'svelte/require-each-key': 'off'
    }
  }
];
