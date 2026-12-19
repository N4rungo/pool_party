<!--
  MatchInfoOverlay — affiche le classement du match en cours, accessible
  depuis le bouton 🏆 dans l'en-tête du jeu.

  Props :
    - open       : boolean — contrôle la visibilité
    - currentGame: numéro de la partie en cours
    - totalGames : nombre total de parties
    - matchScores: { playerName: matchPoints }
    - results    : tableau des résultats déjà joués
-->
<script>
  import Overlay from './Overlay.svelte';
  import MatchStandings from './MatchStandings.svelte';
  import { winTarget } from '#lib/stores/match.js';
  import { t } from 'svelte-i18n';

  /**
   * @typedef {Object} Props
   * @property {boolean} [open]
   * @property {number} [currentGame]
   * @property {number} [totalGames]
   * @property {any} [matchScores]
   * @property {any} [results]
   * @property {() => void} [onclose]
   */

  /** @type {Props} */
  let {
    open = false,
    currentGame = 1,
    totalGames = 3,
    matchScores = {},
    results = [],
    onclose
  } = $props();

  let sortedPlayers = $derived(
    Object.entries(matchScores)
      .map(([name, pts]) => ({ name, pts }))
      .sort((a, b) => b.pts - a.pts)
  );

  let maxPts = $derived(sortedPlayers.length > 0 ? sortedPlayers[0].pts : 0);

  function wonGame(playerName, gameNumber) {
    const result = results.find((r) => r.gameNumber === gameNumber);
    return result ? result.winners.includes(playerName) : false;
  }
</script>

<Overlay {open} {onclose}>
  <div class="info-content">
    <div class="info-header">{$t('match.inProgress')}</div>
    <div class="info-progress">
      {$t('match.game', { values: { n: currentGame, total: totalGames } })}
    </div>

    <div class="section-label">{$t('match.ranking')}</div>
    <MatchStandings
      gap={6}
      marginBottom={20}
      rows={sortedPlayers.map((player) => ({
        name: player.name,
        pts: `${player.pts} / ${winTarget(totalGames)}`,
        highlight: player.pts === maxPts && player.pts > 0
      }))}
    />

    {#if results.length > 0}
      <div class="section-label">{$t('match.gamesPlayed')}</div>
      <div class="game-grid">
        <div class="grid-header">
          <div class="grid-name-cell"></div>
          {#each Array(results.length) as _, g}
            <div class="grid-game-cell">P{g + 1}</div>
          {/each}
        </div>
        {#each sortedPlayers as player}
          <div class="grid-row">
            <div class="grid-name-cell">{player.name}</div>
            {#each Array(results.length) as _, g}
              <div class="grid-game-cell" class:win-cell={wonGame(player.name, g + 1)}>
                {wonGame(player.name, g + 1) ? '✓' : '·'}
              </div>
            {/each}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</Overlay>

<style>
  .info-content {
    text-align: center;
    padding: 4px 0 8px;
  }

  .info-header {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.55);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 4px;
  }

  .info-progress {
    font-size: 22px;
    font-weight: bold;
    color: var(--color-gold);
    margin-bottom: 20px;
  }

  .section-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 8px;
    text-align: left;
  }

  /* Grille parties jouées */
  .game-grid {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 8px;
    font-size: 13px;
  }

  .grid-header,
  .grid-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .grid-name-cell {
    flex: 1;
    text-align: left;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 4px 0;
  }

  .grid-game-cell {
    width: 28px;
    text-align: center;
    color: rgba(var(--color-text-rgb), 0.4);
    flex-shrink: 0;
  }

  .grid-header .grid-game-cell {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.35);
  }

  .win-cell {
    color: var(--color-gold);
    font-weight: bold;
  }
</style>
