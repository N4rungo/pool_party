<!--
  Astuces d'un jeu (« Bon à savoir ») : l'interface et les règles de base,
  en quelques lignes. Ouvertes au lancement de la partie (voir
  GameLayout), et depuis le lien en haut des règles (voir RulesViewer).
  Textes : i18n `tips.<gameId>` (liste). Sans texte pour ce jeu, rien ne
  s'affiche (`hasTips`).
-->
<script module>
  import { get } from 'svelte/store';
  import { json } from 'svelte-i18n';

  /** Ce jeu a-t-il des astuces ? */
  export function hasTips(gameId) {
    const items = get(json)(`tips.${gameId}`);
    return Array.isArray(items) && items.length > 0;
  }
</script>

<script>
  import { t } from 'svelte-i18n';
  import Overlay from './Overlay.svelte';
  import { tipsHidden, setTipsHidden } from '#lib/stores/tips.js';

  /** @type {{ gameId: string, open: boolean, onclose: () => void }} */
  let { gameId, open, onclose } = $props();

  /** @type {string[]} */
  const items = $derived(/** @type {any} */ ($json(`tips.${gameId}`)) ?? []);
  let dontShow = $state(false);

  // à l'ouverture : la case reflète le réglage enregistré
  $effect(() => {
    if (open) dontShow = tipsHidden(gameId);
  });

  function close() {
    setTipsHidden(gameId, dontShow);
    onclose();
  }
</script>

<Overlay {open} onclose={close} dismissOnBackdrop={false}>
  <div class="tips-content">
    <div class="tips-title">{$t('tips.title')}</div>
    <ul class="tips-list">
      {#each items as item (item)}
        <li>{item}</li>
      {/each}
    </ul>
    <label class="tips-checkbox">
      <input type="checkbox" bind:checked={dontShow} />
      {$t('tips.dontShowAgain')}
    </label>
  </div>
  {#snippet footer()}
    <button class="btn-main btn-gold" onclick={close}>{$t('tips.ok')}</button>
  {/snippet}
</Overlay>

<style>
  .tips-content {
    text-align: left;
  }
  .tips-title {
    text-align: center;
    font-size: 20px;
    font-weight: bold;
    color: var(--color-gold);
    margin-bottom: 14px;
  }
  /* puces simples, comme l'introduction du RDS */
  .tips-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0 0 16px;
    padding: 0 0 0 20px;
  }
  .tips-list li {
    font-size: 14px;
    line-height: 1.5;
    color: rgba(var(--color-text-rgb), 0.85);
  }
  .tips-checkbox {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    cursor: pointer;
  }
  .tips-checkbox input {
    width: 16px;
    height: 16px;
    accent-color: var(--color-gold);
    cursor: pointer;
  }
</style>
