<!--
  Avertissement discret sous le choix du nombre de joueurs : au-delà du
  maximum recommandé pour le jeu (celui du filtre « On joue à quoi ? »),
  on peut jouer, mais les parties s'allongent.
-->
<script>
  import { t } from 'svelte-i18n';
  import { recommendedMax } from '#lib/games.js';

  /** @type {{ gameId: string, count: number }} */
  let { gameId, count } = $props();
  const max = $derived(recommendedMax(gameId));
</script>

{#if count > max}
  <p class="player-hint" role="note">
    {$t('setup.playerHint', { values: { max } })}
  </p>
{/if}

<style>
  .player-hint {
    margin: 6px 0 0;
    font-size: 12px;
    line-height: 1.35;
    text-align: center;
    color: rgba(var(--color-text-rgb), 0.6);
  }
</style>
