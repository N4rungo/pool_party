<script>
  import Overlay from './Overlay.svelte';
  import MatchStandings from './MatchStandings.svelte';
  import { t } from 'svelte-i18n';

  /**
   * @typedef {Object} Props
   * @property {any} [matchScores]
   * @property {any} [results]
   * @property {number} [totalGames]
   * @property {boolean} [abandoned]
   * @property {any} [onPlayAgain]
   * @property {any} [onNewGame]  bouton « 🏠 Accueil »
   */

  /** @type {Props} */
  let {
    matchScores = {},
    results = [],
    totalGames = 3,
    abandoned = false,
    onPlayAgain = () => {},
    onNewGame = () => {},
    variant = 'A' // TEMP maquettes
  } = $props();

  // Meilleurs breaks (jeux à break) : par partie, et sur tout le match
  let hasBreaks = $derived(results.some((r) => r.breaks));
  function breakIn(name, gameNumber) {
    return results.find((r) => r.gameNumber === gameNumber)?.breaks?.[name] ?? null;
  }
  function bestBreak(name) {
    const v = results.map((r) => r.breaks?.[name]).filter((x) => typeof x === 'number');
    return v.length ? Math.max(...v) : null;
  }

  let sortedPlayers = $derived(
    Object.entries(matchScores)
      .map(([name, pts]) => ({ name, pts }))
      .sort((a, b) => b.pts - a.pts)
  );

  let gamesPlayed = $derived(results.length);

  let maxPts = $derived(sortedPlayers.length > 0 ? sortedPlayers[0].pts : 0);
  let matchWinners = $derived(sortedPlayers.filter((p) => p.pts === maxPts).map((p) => p.name));
  let isTie = $derived(matchWinners.length > 1);

  let winnerText = $derived(isTie ? matchWinners.join(' & ') : (matchWinners[0] ?? '—'));

  let players = $derived(sortedPlayers.map((p) => p.name));

  function wonGame(playerName, gameNumber) {
    const result = results.find((r) => r.gameNumber === gameNumber);
    if (!result) return false;
    return result.winners.includes(playerName);
  }
</script>

<Overlay open={true} dismissOnBackdrop={false} showClose={false}>
  <div class="summary-content">
    <div class="summary-header">
      {abandoned ? $t('match.matchAbandoned') : $t('match.matchFinished')}
    </div>

    <div class="summary-trophy">{abandoned ? '🚪' : '🏆'}</div>
    <div class="summary-winner-label">
      {#if isTie}{$t('match.tie')}{:else}{$t('match.winner')}{/if}
    </div>
    <div class="summary-winner-name">{winnerText}</div>

    <div class="section-label">{$t('match.finalRanking')}</div>
    <MatchStandings
      marginBottom={14}
      boldPts
      rows={sortedPlayers.map((player, i) => ({
        name: player.name,
        pts:
          hasBreaks && variant !== 'D'
            ? `${player.pts} / ${gamesPlayed} · 🏅 ${bestBreak(player.name) ?? 0}`
            : `${player.pts} / ${gamesPlayed}`,
        highlight: (i === 0 && !isTie) || (isTie && player.pts === maxPts)
      }))}
    />

    {#if results.length > 0 && players.length > 0}
      <div class="section-label">
        {$t('match.gamesDetail')} <span class="bo-tag">BO {totalGames}</span>
      </div>
      <div class="game-grid">
        <div class="grid-header">
          <div class="grid-name-cell"></div>
          {#each Array(gamesPlayed) as _, g}
            <div class="grid-game-cell">P{g + 1}</div>
          {/each}
          {#if hasBreaks && variant === 'D'}<div class="grid-game-cell best-cell">🏅</div>{/if}
        </div>
        {#each players as name}
          <div class="grid-row">
            <div class="grid-name-cell">{name}</div>
            {#each Array(gamesPlayed) as _, g}
              <div
                class="grid-game-cell"
                class:win-cell={wonGame(name, g + 1)}
                class:break-cell={hasBreaks && variant === 'B'}
              >
                {#if hasBreaks && variant === 'B'}
                  {breakIn(name, g + 1) ?? '·'}
                {:else if hasBreaks && variant === 'C'}
                  <span class="cell-mark">{wonGame(name, g + 1) ? '✓' : '·'}</span>
                  <span class="cell-break">{breakIn(name, g + 1) ?? ''}</span>
                {:else}
                  {wonGame(name, g + 1) ? '✓' : '·'}
                {/if}
              </div>
            {/each}
            {#if hasBreaks && variant === 'D'}
              <div class="grid-game-cell best-cell">{bestBreak(name) ?? 0}</div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>

  {#snippet footer()}
    {#if !abandoned}
      <button class="btn-main btn-gold" onclick={onPlayAgain}>
        {$t('match.playAgain')}
      </button>
    {/if}
    <button class="btn-main btn-gray" onclick={onNewGame}>
      {$t('match.home')}
    </button>
  {/snippet}
</Overlay>

<style>
  .summary-content {
    text-align: center;
  }

  .summary-header {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.55);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 10px;
  }

  .summary-trophy {
    font-size: 40px;
    line-height: 1;
    margin-bottom: 6px;
  }

  .summary-winner-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 4px;
  }

  .summary-winner-name {
    font-size: 24px;
    font-weight: bold;
    color: var(--color-gold);
    text-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.4);
    margin-bottom: 16px;
  }

  .section-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 8px;
    text-align: left;
  }

  .bo-tag {
    font-size: 10px;
    color: rgba(var(--color-gold-rgb), 0.7);
    font-weight: bold;
    letter-spacing: 0.5px;
    vertical-align: middle;
    margin-left: 4px;
  }

  .game-grid {
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 12px;
    overflow: hidden;
    font-size: 13px;
  }

  .grid-header,
  .grid-row {
    display: flex;
    align-items: center;
    border-bottom: 1px solid rgba(var(--color-text-rgb), 0.05);
  }

  .grid-row:last-child {
    border-bottom: none;
  }
  .grid-header {
    background: rgba(0, 0, 0, 0.15);
  }

  .grid-name-cell {
    flex: 1;
    padding: 8px 10px;
    text-align: left;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  .grid-header .grid-name-cell {
    color: rgba(var(--color-text-rgb), 0.35);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .grid-game-cell {
    width: 36px;
    flex-shrink: 0;
    padding: 8px 4px;
    text-align: center;
    color: rgba(var(--color-text-rgb), 0.25);
    font-size: 12px;
  }

  .grid-header .grid-game-cell {
    color: rgba(var(--color-text-rgb), 0.35);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .grid-game-cell.win-cell {
    color: var(--color-gold);
    font-weight: bold;
    font-size: 15px;
  }

  .grid-game-cell.break-cell {
    color: rgba(var(--color-text-rgb), 0.6);
    font-size: 13px;
  }
  .grid-game-cell.break-cell.win-cell {
    color: var(--color-gold);
    background: rgba(var(--color-gold-rgb), 0.12);
  }

  .cell-mark,
  .cell-break {
    display: block;
    line-height: 1.2;
  }
  .cell-break {
    font-size: 10px;
    font-weight: normal;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  .grid-game-cell.best-cell {
    width: 44px;
    color: var(--color-gold);
    font-weight: bold;
    border-left: 1px solid rgba(var(--color-text-rgb), 0.08);
  }
</style>
