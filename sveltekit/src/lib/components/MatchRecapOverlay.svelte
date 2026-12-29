<script>
  import Overlay from './Overlay.svelte';
  import MatchStandings from './MatchStandings.svelte';
  import { winTarget } from '#lib/stores/match.js';
  import { t } from 'svelte-i18n';

  /**
   * @typedef {Object} Props
   * @property {number} [gameNumber]
   * @property {number} [totalGames]
   * @property {any} [winners]
   * @property {any} [matchScores]
   * @property {boolean} [isLastGame]
   * @property {any} [onNext]
   * @property {any} [onViewFinal]
   * @property {any} [onAbandon]
   * @property {any} [onUndo]
   * @property {boolean} [canUndo]
   * @property {number} [continuePlace]  place à jouer en continuant la partie (0 : pas de choix)
   * @property {any} [onContinue]
   */

  /** @type {Props} */
  let {
    gameNumber = 1,
    totalGames = 3,
    winners = [],
    matchScores = {},
    isLastGame = false,
    onNext = () => {},
    onViewFinal = () => {},
    onAbandon = () => {},
    onUndo = null,
    canUndo = false,
    continuePlace = 0,
    onContinue = () => {},
    results = [],
    variant = 'R1' // TEMP maquettes
  } = $props();

  // Meilleur break de chacun : dans la partie qui vient de finir, et sur le match
  let gameBreaks = $derived(results.find((r) => r.gameNumber === gameNumber)?.breaks ?? null);
  function matchBest(name) {
    const v = results.map((r) => r.breaks?.[name]).filter((x) => typeof x === 'number');
    return v.length ? Math.max(...v) : 0;
  }
  function ptsText(player) {
    const wins = $t('match.wins', { values: { count: player.pts } });
    if (!gameBreaks) return wins;
    const b = gameBreaks[player.name] ?? 0;
    if (variant === 'R2') return `${wins} · 🏅 ${b} (max ${matchBest(player.name)})`;
    return `${wins} · 🏅 ${b}`;
  }

  let sortedPlayers = $derived(
    Object.entries(matchScores)
      .map(([name, pts]) => ({ name, pts }))
      .sort((a, b) => b.pts - a.pts)
  );

  let winnerText = $derived(winners.length === 1 ? winners[0] : winners.join(' & '));

  let target = $derived(winTarget(totalGames));
  let matchWinner = $derived(sortedPlayers.find((p) => p.pts >= target)?.name ?? null);
  let isMatchClinched = $derived(matchWinner !== null);
</script>

<Overlay open={true} dismissOnBackdrop={false} showClose={false}>
  <div class="recap-content">
    <div class="recap-header">
      {$t('match.gameFinished', { values: { n: gameNumber, total: totalGames } })}
    </div>

    <div class="recap-winner-row">
      <span class="recap-winner-trophy">🏆</span>
      <span class="recap-winner-name">{winnerText}</span>
    </div>
    <div class="recap-winner-sub">{$t('match.winsGame')}</div>

    {#if isMatchClinched && !isLastGame}
      <div class="recap-match-won">{$t('match.matchWon', { values: { name: matchWinner } })}</div>
    {/if}

    <div class="recap-standings-label">{$t('match.standingsLabel')}</div>
    <MatchStandings
      rows={sortedPlayers.map((player, i) => ({
        name: player.name,
        pts: ptsText(player),
        highlight: i === 0 && player.pts > 0
      }))}
    />
  </div>

  {#snippet footer()}
    {#if onUndo && canUndo}
      <button class="btn-undo" onclick={onUndo}>
        {$t('win.undo')}
      </button>
    {/if}

    {#if continuePlace}
      <button class="btn-main btn-gray" onclick={onContinue}>
        {$t('win.continue', { values: { place: continuePlace } })}
      </button>
    {/if}

    {#if isLastGame}
      <button class="btn-main btn-gold" onclick={onViewFinal}>
        {$t('match.viewFinal')}
      </button>
    {:else if isMatchClinched}
      <button class="btn-main btn-gold" onclick={onViewFinal}>
        {$t('match.endMatch')}
      </button>
      <button class="btn-main btn-gray" onclick={onNext}>
        {$t('match.continueForFun')}
      </button>
    {:else}
      <button class="btn-main btn-gold" onclick={onNext}>
        {$t('match.nextGame')}
      </button>
    {/if}

    <button class="btn-abandon" onclick={onAbandon}>
      {$t('match.abandon')}
    </button>
  {/snippet}
</Overlay>

<style>
  .recap-content {
    text-align: center;
  }

  .recap-header {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.55);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 10px;
  }

  .recap-winner-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-bottom: 4px;
  }

  .recap-winner-trophy {
    font-size: 28px;
    line-height: 1;
  }

  .recap-winner-name {
    font-size: 22px;
    font-weight: bold;
    color: var(--color-gold);
    text-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.4);
  }

  .recap-winner-sub {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.5);
    margin-bottom: 14px;
  }

  .recap-match-won {
    font-size: 13px;
    font-weight: bold;
    color: var(--color-gold);
    background: rgba(var(--color-gold-rgb), 0.1);
    border: 1px solid rgba(var(--color-gold-rgb), 0.3);
    border-radius: 10px;
    padding: 7px 14px;
    margin-bottom: 10px;
  }

  .recap-standings-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 6px;
  }

  .btn-undo {
    display: block;
    width: 100%;
    background: rgba(var(--color-text-rgb), 0.07);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    border-radius: 12px;
    color: rgba(var(--color-text-rgb), 0.65);
    font-family: inherit;
    font-size: 14px;
    cursor: pointer;
    padding: 10px;
    margin-bottom: 10px;
    transition:
      background 0.15s,
      color 0.15s;
  }

  .btn-undo:hover {
    background: rgba(var(--color-text-rgb), 0.12);
    color: white;
  }

  .btn-abandon {
    background: none;
    border: none;
    color: rgba(var(--color-text-rgb), 0.35);
    font-family: inherit;
    font-size: 13px;
    cursor: pointer;
    padding: 6px 8px 0;
    text-decoration: underline;
    text-underline-offset: 3px;
    transition: color 0.15s;
  }

  .btn-abandon:hover {
    color: rgba(var(--color-text-rgb), 0.6);
  }
</style>
