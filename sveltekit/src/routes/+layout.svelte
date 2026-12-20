<!--
  Layout racine de l'application.

  Tout ce qu'on met ici entoure CHAQUE page (launcher, jeux, etc.).
  Le {@render children()} est l'emplacement où SvelteKit injecte la page courante.

  C'est ici qu'on importe le CSS global (app.css) avec ses design tokens,
  puis les styles partagés des pages de jeu (#lib/styles/game.css), et qu'on monte les composants globaux (Toast, ConfirmDialog).
-->
<script>
  import '../app.css';
  import '#lib/styles/game.css';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import Toast from '#lib/components/Toast.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import LangPicker from '#lib/components/LangPicker.svelte';
  import { waitLocale } from 'svelte-i18n';
  import { setLang, hasChosenLang } from '#lib/i18n/index.js';
  import { browser } from '$app/env';
  import { themeStore, applyTheme } from '#lib/stores/theme.js';
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();

  afterNavigate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

  onMount(() => {
    applyTheme($themeStore);
    // Service worker (hors-ligne) : module fourni par @vite-pwa/sveltekit,
    // fonctionne en build comme en dev (contrairement à l'ancien <script> d'app.html).
    // Pas dans l'appli Android : ses fichiers sont déjà sur le téléphone.
    if (!__NATIVE_APP__)
      import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
    else import('#lib/app/android.js').then(({ setupAndroid }) => setupAndroid());
  });

  // Pas de choix de langue imposé sur la politique de confidentialité : on y
  // arrive souvent depuis le Play Store, et elle a son propre sélecteur FR / EN.
  let langPickerOpen = $state(browser && !hasChosenLang() && page.route.id !== '/(shell)/privacy');

  function handleLangPick(lang) {
    setLang(lang);
    langPickerOpen = false;
  }
</script>

{#await waitLocale()}
  <!-- traductions en cours de chargement -->
{:then}
  {@render children?.()}
  <Toast />
  <ConfirmDialog />
  <LangPicker open={langPickerOpen} onpick={handleLangPick} />
{/await}
