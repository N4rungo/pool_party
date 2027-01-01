<script>
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { profilesStore } from '#lib/stores/profiles.js';
  import { historyStore, PERIODS, filterByPeriod } from '#lib/stores/history.js';
  import { globalLeaderboard, gameLeaderboard, gameSortOptions } from '#lib/utils/stats.js';
  import { GAMES } from '#lib/games.js';
  import HistoryList from '#lib/components/HistoryList.svelte';
  import ChipScroller from '#lib/components/ChipScroller.svelte';
  import SegmentedControl from '#lib/components/SegmentedControl.svelte';
  import { t } from 'svelte-i18n';

  // RDS n'a pas d'historique de partie (pas de victoires/défaites) — son
  // seul indicateur (niveau atteint) est déjà affiché sur la fiche du
  // joueur, donc on l'exclut du filtre "Par jeu".
  const LEADERBOARD_GAMES = GAMES.filter((g) => g.id !== 'rds');

  let tab = $state('global');

  // ── Global ──────────────────────────────────────────────────────────────
  let globalPeriodId = $state('all');
  let globalSortBy = $state('won');

  let globalHistory = $derived(filterByPeriod($historyStore, globalPeriodId));
  let globalBoard = $derived(globalLeaderboard(globalHistory, $profilesStore, globalSortBy));

  // ── Par jeu ─────────────────────────────────────────────────────────────
  let jeuPeriodId = $state('all');
  let selectedGameId = $state(GAMES[0].id);
  let gameSortBy = $state('won');

  let jeuHistory = $derived(filterByPeriod($historyStore, jeuPeriodId));
  let gameBoard = $derived(gameLeaderboard(jeuHistory, $profilesStore, selectedGameId, gameSortBy));
  let sortOptions = $derived(gameSortOptions(selectedGameId));
  // Le tri choisi n'existe pas pour tous les jeux : on revient au premier.
  $effect.pre(() => {
    if (!sortOptions.includes(gameSortBy)) gameSortBy = sortOptions[0];
  });

  // ── Historique ──────────────────────────────────────────────────────────
  let histPeriodId = $state('all');
  let histGameId = $state('all');
  let histEntries = $derived(
    filterByPeriod($historyStore, histPeriodId)
      .filter((e) => histGameId === 'all' || e.gameId === histGameId)
      .sort((a, b) => b.playedAt - a.playedAt)
  );

  // ── Helpers ─────────────────────────────────────────────────────────────
  let PERIOD_SHORT = $derived({
    '1d': $t('stats.periods.1d'),
    '7d': $t('stats.periods.7d'),
    '30d': $t('stats.periods.30d'),
    '6m': $t('stats.periods.6m'),
    all: $t('stats.periods.all')
  });

  // ── Choix des filtres ───────────────────────────────────────────────────
  let periodOptions = $derived(PERIODS.map((p) => ({ id: p.id, label: PERIOD_SHORT[p.id] })));
  let gameOptions = $derived(
    LEADERBOARD_GAMES.map((g) => ({ id: g.id, label: $t('games.names.' + g.id) }))
  );
  let histGameOptions = $derived([
    { id: 'all', label: $t('stats.history.allGames') },
    ...gameOptions
  ]);
  const sortLabels = (ids) => ids.map((id) => ({ id, label: $t('stats.sort.' + id) }));

  function statLabel(sortBy, stats) {
    if (sortBy === 'winRate')
      return $t('stats.statLabel.winRate', { values: { rate: stats.winRate } });
    if (sortBy === 'won') return $t('stats.statLabel.won', { values: { count: stats.won } });
    if (sortBy === 'played')
      return $t('stats.statLabel.played', { values: { count: stats.played } });
    const v = stats[sortBy];
    return v !== null && v !== undefined ? String(v) : '—';
  }
</script>

<div class="page">
  <div class="tabs-bar">
    <button class="tab-btn" class:active={tab === 'global'} onclick={() => (tab = 'global')}>
      {$t('stats.global')}
    </button>
    <button class="tab-btn" class:active={tab === 'jeux'} onclick={() => (tab = 'jeux')}>
      {$t('stats.byGame')}
    </button>
    <button
      class="tab-btn"
      class:active={tab === 'historique'}
      onclick={() => (tab = 'historique')}
    >
      {$t('stats.history.tab')}
    </button>
  </div>

  <!-- ══ GLOBAL ══ -->
  {#if tab === 'global'}
    <div class="filters-row">
      <SegmentedControl
        options={periodOptions}
        bind:value={globalPeriodId}
        label={$t('stats.filter.period')}
      />
      <ChipScroller
        options={sortLabels(['won', 'played', 'winRate'])}
        bind:value={globalSortBy}
        label={$t('stats.filter.sort')}
      />
    </div>

    {#if globalBoard.length === 0}
      <div class="empty-state">{$t('stats.noStats')}</div>
    {:else}
      <div class="leaderboard">
        {#each globalBoard as row, i}
          <button
            class="lb-row"
            onclick={() => goto(resolve('/(shell)/stats/[id]', { id: row.profile.id }))}
          >
            <span class="lb-rank" class:lb-rank-top={i < 3}>{i + 1}</span>
            <span class="lb-name">{row.profile.name}</span>
            <span class="lb-stat">{statLabel(globalSortBy, row.stats)}</span>
            <span class="lb-arrow">›</span>
          </button>
        {/each}
      </div>
    {/if}

    <!-- ══ HISTORIQUE ══ -->
  {:else if tab === 'historique'}
    <div class="filters-row">
      <ChipScroller
        options={histGameOptions}
        bind:value={histGameId}
        label={$t('stats.filter.game')}
      />
      <SegmentedControl
        options={periodOptions}
        bind:value={histPeriodId}
        label={$t('stats.filter.period')}
      />
    </div>

    {#if histEntries.length === 0}
      <div class="empty-state">{$t('stats.detail.noGames')}</div>
    {:else}
      {#key histGameId + histPeriodId}
        <HistoryList entries={histEntries} />
      {/key}
    {/if}

    <!-- ══ PAR JEU ══ -->
  {:else}
    <div class="filters-row">
      <ChipScroller
        options={gameOptions}
        bind:value={selectedGameId}
        label={$t('stats.filter.game')}
      />
      <SegmentedControl
        options={periodOptions}
        bind:value={jeuPeriodId}
        label={$t('stats.filter.period')}
      />
      <ChipScroller
        options={sortLabels(sortOptions)}
        bind:value={gameSortBy}
        label={$t('stats.filter.sort')}
      />
    </div>

    {#if gameBoard.length === 0}
      <div class="empty-state">{$t('stats.noStatsGame')}</div>
    {:else}
      <div class="leaderboard">
        {#each gameBoard as row, i}
          <button
            class="lb-row"
            onclick={() => goto(resolve('/(shell)/stats/[id]', { id: row.profile.id }))}
          >
            <span class="lb-rank" class:lb-rank-top={i < 3}>{i + 1}</span>
            <span class="lb-name">{row.profile.name}</span>
            <span class="lb-stat">{statLabel(gameSortBy, row.stats)}</span>
            <span class="lb-arrow">›</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .page {
    padding-top: 16px;
    gap: 10px;
  }

  .tabs-bar {
    display: flex;
    gap: 6px;
  }

  .tab-btn {
    flex: 1;
    padding: 10px 6px;
    border: 1px solid rgba(var(--color-text-rgb), 0.12);
    border-radius: 12px;
    background: rgba(0, 0, 0, 0.2);
    color: rgba(var(--color-text-rgb), 0.55);
    font-family: inherit;
    font-size: 13px;
    font-weight: bold;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    transition:
      background 0.15s,
      color 0.15s,
      border-color 0.15s;
    -webkit-tap-highlight-color: transparent;
  }

  .tab-btn.active {
    background: rgba(var(--color-gold-rgb), 0.15);
    border-color: rgba(var(--color-gold-rgb), 0.5);
    color: var(--color-gold);
  }

  .filters-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .leaderboard {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .lb-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 12px;
    padding: 12px 14px;
    cursor: pointer;
    text-align: left;
    font-family: inherit;
    color: white;
    -webkit-tap-highlight-color: transparent;
    transition: background 0.12s;
  }

  .lb-row:active {
    background: rgba(0, 0, 0, 0.35);
  }

  .lb-rank {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.35);
    width: 20px;
    text-align: center;
    flex-shrink: 0;
  }

  .lb-rank.lb-rank-top {
    color: var(--color-gold);
    font-weight: bold;
  }
  .lb-name {
    flex: 1;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .lb-stat {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
  }
  .lb-arrow {
    font-size: 16px;
    color: rgba(var(--color-text-rgb), 0.25);
    flex-shrink: 0;
  }
</style>
