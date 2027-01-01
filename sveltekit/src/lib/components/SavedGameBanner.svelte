<!--
  Bandeau « Partie en cours » de l'accueil : la partie sauvegardée
  (#lib/stores/savedGame.js), à reprendre d'un tap ou à abandonner.
  Ne s'affiche que s'il y a une sauvegarde.
-->
<script>
  import { resolve } from '$app/paths';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import { GAMES } from '#lib/games.js';
  import { dynamicAsset } from '#lib/paths.js';
  import { savedGameStore, clearSavedGame } from '#lib/stores/savedGame.js';
  import { matchStore, endMatch } from '#lib/stores/match.js';
  import { askConfirm } from '#lib/stores/confirm.js';

  const game = $derived($savedGameStore && GAMES.find((g) => g.id === $savedGameStore.gameId));

  async function discard() {
    const _t = get(t);
    const ok = await askConfirm(
      _t('confirm.discardSaved', { values: { game: _t('games.names.' + game.id) } }),
      {
        confirmLabel: _t('confirm.abandonLabel'),
        cancelLabel: _t('confirm.continueLabel')
      }
    );
    if (!ok) return;
    const m = get(matchStore);
    if (m.isActive && m.gameId === game.id) endMatch();
    clearSavedGame();
  }
</script>

{#if game}
  <div class="saved-game">
    <a class="saved-play" href={resolve(/** @type {import('$app/types').Path} */ (game.id))}>
      <img class="saved-icon" src={dynamicAsset(game.icon)} alt="" />
      <span class="saved-info">
        <span class="saved-label">{$t('home.savedTitle')}</span>
        <span class="saved-title">{$t('games.names.' + game.id)}</span>
        {#if $savedGameStore.players.length}
          <span class="saved-players">{$savedGameStore.players.join(', ')}</span>
        {/if}
      </span>
      <span class="saved-resume">{$t('home.savedResume')} ▶</span>
    </a>
    <button class="saved-discard" onclick={discard} aria-label={$t('home.savedDiscard')}>✕</button>
  </div>
{/if}

<style>
  .saved-game {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 14px;
    padding: 10px 8px 10px 14px;
    border-radius: 16px;
    border: 1px solid rgba(var(--color-gold-rgb), 0.6);
    background: linear-gradient(145deg, rgba(var(--color-gold-rgb), 0.16), rgba(0, 0, 0, 0.2));
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
  }

  .saved-play {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
    min-width: 0;
    color: inherit;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
  }

  .saved-icon {
    width: 40px;
    height: 40px;
    object-fit: contain;
    flex-shrink: 0;
  }

  .saved-info {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  .saved-label {
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(var(--color-text-rgb), 0.6);
  }

  .saved-title {
    font-size: 17px;
    font-weight: bold;
    color: var(--color-gold);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .saved-players {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.7);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .saved-resume {
    flex-shrink: 0;
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--color-gold);
    color: var(--color-pool-dark);
    font-weight: bold;
    font-size: 14px;
  }

  .saved-discard {
    flex-shrink: 0;
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: rgba(var(--color-text-rgb), 0.6);
    font-size: 16px;
    cursor: pointer;
  }
</style>
