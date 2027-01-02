<script>
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { profilesStore, renameProfile } from '#lib/stores/profiles.js';
  import { historyStore, PERIODS, filterByPeriod } from '#lib/stores/history.js';
  import { globalStats, gameStats, playedGameIds } from '#lib/utils/stats.js';
  import { GAMES } from '#lib/games.js';
  import { getProgress as getRdsProgress } from '#lib/stores/rds.js';
  import { t } from 'svelte-i18n';
  import HistoryList from '#lib/components/HistoryList.svelte';
  import ChipScroller from '#lib/components/ChipScroller.svelte';
  import SegmentedControl from '#lib/components/SegmentedControl.svelte';

  const MAX_NAME = 16;

  let profileId = $derived(page.params.id);
  let profile = $derived($profilesStore.find((p) => p.id === profileId) ?? null);

  // Redirect if profile not found (e.g., deleted)
  $effect(() => {
    if (typeof window !== 'undefined' && $profilesStore.length > 0 && !profile) {
      goto(resolve('/(shell)/stats'));
    }
  });

  let gStats = $derived(globalStats($historyStore, profileId));
  let gameIds = $derived(playedGameIds($historyStore, profileId));
  let games = $derived(GAMES.filter((g) => gameIds.includes(g.id)));

  // RDS best level : simple info supplémentaire, ne compte ni comme partie
  // jouée ni comme victoire (RDS n'est pas suivi via l'historique de match).
  let rdsProgress = $derived(getRdsProgress(profileId));

  // Onglets comme dans les stats globales : « Par jeu » (un jeu choisi dans
  // les pilules), « Historique » (filtres jeu et période)
  let tab = $state('jeux');
  let selectedGameId = $state('');
  // jeu choisi : le premier joué, tant qu'on n'en a pas choisi un autre
  $effect.pre(() => {
    if (!gameIds.includes(selectedGameId)) selectedGameId = games[0]?.id ?? '';
  });
  const showGames = $derived(tab === 'jeux' && games.length > 0);

  let currentGameStats = $derived(
    showGames ? gameStats($historyStore, profileId, selectedGameId) : null
  );
  let gameOptions = $derived(games.map((g) => ({ id: g.id, label: $t('games.names.' + g.id) })));

  // Historique du joueur, du plus récent au plus ancien
  let histGameId = $state('all');
  let histPeriodId = $state('all');
  let history = $derived(
    filterByPeriod($historyStore, histPeriodId)
      .filter((e) => e.players.some((p) => p.profileId === profileId))
      .filter((e) => histGameId === 'all' || e.gameId === histGameId)
      .sort((a, b) => b.playedAt - a.playedAt)
  );
  let histGameOptions = $derived([
    { id: 'all', label: $t('stats.history.allGames') },
    ...gameOptions
  ]);
  let periodOptions = $derived(
    PERIODS.map((p) => ({ id: p.id, label: $t('stats.periods.' + p.id) }))
  );

  // ── Rename ───────────────────────────────────────────────────────────────
  let editing = $state(false);
  let editName = $state('');

  function startRename() {
    if (!profile) return;
    editName = profile.name;
    editing = true;
  }

  function commitRename() {
    if (editName.trim()) renameProfile(profileId, editName.trim());
    editing = false;
  }

  function cancelRename() {
    editing = false;
  }
</script>

{#if profile}
  <div id="player-detail">
    <!-- Header -->
    <div class="page-header">
      <button class="btn-back" onclick={() => goto(resolve('/(shell)/stats'))}>‹</button>
      {#if editing}
        <input
          type="text"
          bind:value={editName}
          maxlength={MAX_NAME}
          class="name-input"
          onkeydown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') cancelRename();
          }}
        />
        <button
          class="icon-btn icon-btn-green"
          onclick={commitRename}
          title={$t('players.validate')}
        >
          ✓
        </button>
        <button class="icon-btn" onclick={cancelRename} title={$t('players.cancel')}>✕</button>
      {:else}
        <span class="player-name">{profile.name}</span>
        <button class="icon-btn" onclick={startRename} title={$t('players.rename')}>✏️</button>
        {#if rdsProgress}
          <div class="header-rds-badge">
            <span class="header-rds-label">{$t('stats.detail.rdsLevel')}</span>
            <span class="header-rds-value">{rdsProgress.maxLevel}</span>
          </div>
        {/if}
      {/if}
    </div>

    <!-- Global summary -->
    <div class="summary-bar">
      <div class="summary-item">
        <div class="summary-value">{gStats.played}</div>
        <div class="summary-label">{$t('stats.detail.games')}</div>
      </div>
      <div class="summary-sep"></div>
      <div class="summary-item">
        <div class="summary-value">{gStats.won}</div>
        <div class="summary-label">{$t('stats.detail.wins')}</div>
      </div>
      <div class="summary-sep"></div>
      <div class="summary-item">
        <div class="summary-value">{gStats.winRate} %</div>
        <div class="summary-label">{$t('stats.detail.winRateBar')}</div>
      </div>
    </div>

    <!-- Onglets : Par jeu / Historique -->
    {#if games.length > 0}
      <div class="tabs-bar">
        <button class="tab-btn" class:active={tab === 'jeux'} onclick={() => (tab = 'jeux')}>
          {$t('stats.byGame')}
        </button>
        <button
          class="tab-btn"
          class:active={tab === 'historique'}
          onclick={() => (tab = 'historique')}
        >
          {$t('stats.detail.historyTab')}
        </button>
      </div>
    {/if}

    <!-- ── Historique ── -->
    {#if !showGames}
      <div class="tab-content">
        {#if games.length > 0}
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
        {/if}
        {#if history.length === 0}
          <div class="empty-state">{$t('stats.detail.noGames')}</div>
        {:else}
          {#key histGameId + histPeriodId}
            <HistoryList entries={history} {profileId} />
          {/key}
        {/if}
      </div>

      <!-- ── Stats par jeu ── -->
    {:else if currentGameStats}
      <div class="tab-content">
        <div class="filters-row">
          <ChipScroller
            options={gameOptions}
            bind:value={selectedGameId}
            label={$t('stats.filter.game')}
          />
        </div>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">{currentGameStats.played}</div>
            <div class="stat-label">{$t('stats.detail.games')}</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{currentGameStats.won}</div>
            <div class="stat-label">{$t('stats.detail.wins')}</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{currentGameStats.lost}</div>
            <div class="stat-label">{$t('stats.detail.losses')}</div>
          </div>
          <div class="stat-card stat-card-wide">
            <div class="stat-value">{currentGameStats.winRate} %</div>
            <div class="stat-label">{$t('stats.detail.winRate')}</div>
          </div>
          {#if currentGameStats.maxScore !== null}
            <div class="stat-card">
              <div class="stat-value">{currentGameStats.maxScore}</div>
              <div class="stat-label">
                {$t('stats.gameScore.' + selectedGameId, {
                  default: $t('stats.gameScore.default')
                })}
                {$t('stats.detail.max')}
              </div>
            </div>
          {/if}
          {#if currentGameStats.avgScore !== null}
            <div class="stat-card">
              <div class="stat-value">{currentGameStats.avgScore}</div>
              <div class="stat-label">
                {$t('stats.gameScore.' + selectedGameId, {
                  default: $t('stats.gameScore.default')
                })}
                {$t('stats.detail.avg')}
              </div>
            </div>
          {/if}
          {#if currentGameStats.maxBreak !== null}
            <div class="stat-card">
              <div class="stat-value">{currentGameStats.maxBreak}</div>
              <div class="stat-label">{$t('stats.sort.maxBreak')}</div>
            </div>
          {/if}
          {#if currentGameStats.avgBreak !== null}
            <div class="stat-card">
              <div class="stat-value">{currentGameStats.avgBreak}</div>
              <div class="stat-label">{$t('stats.sort.avgBreak')}</div>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  #player-detail {
    width: var(--content-w, 92%);
    max-width: var(--content-max, 480px);
    padding-top: 10px;
    padding-bottom: 20px;
  }

  /* ── Header ── */
  .page-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 16px 4px 12px;
  }

  .btn-back {
    background: none;
    border: none;
    color: var(--color-gold);
    font-size: 28px;
    line-height: 1;
    cursor: pointer;
    padding: 4px 8px 4px 0;
    flex-shrink: 0;
    -webkit-tap-highlight-color: transparent;
  }

  .player-name {
    flex-shrink: 1;
    min-width: 0;
    font-size: 22px;
    font-weight: bold;
    color: var(--color-gold);
    text-shadow: 0 0 14px rgba(var(--color-gold-rgb), 0.35);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── Badge niveau RDS (aligné à droite du header) ── */
  .header-rds-badge {
    margin-left: auto;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 10px;
    padding: 6px 10px;
  }

  .header-rds-label {
    font-size: 10px;
    color: rgba(var(--color-text-rgb), 0.45);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    white-space: nowrap;
  }

  .header-rds-value {
    font-size: 16px;
    font-weight: bold;
    color: var(--color-gold);
    line-height: 1;
  }

  .name-input {
    flex: 1;
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(var(--color-gold-rgb), 0.5);
    border-radius: 10px;
    color: var(--color-gold);
    font-family: inherit;
    font-size: 18px;
    font-weight: bold;
    padding: 8px 12px;
    outline: none;
    min-width: 0;
  }

  .icon-btn {
    font-size: 18px;
  }

  /* ── Summary bar ── */
  .summary-bar {
    display: flex;
    align-items: center;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 16px;
    padding: 14px 20px;
    margin-bottom: 18px;
    gap: 0;
  }

  .summary-item {
    flex: 1;
    text-align: center;
  }

  .summary-value {
    font-size: 22px;
    font-weight: bold;
    color: var(--color-gold);
    line-height: 1;
    margin-bottom: 4px;
  }

  .summary-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.45);
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }

  .summary-sep {
    width: 1px;
    height: 36px;
    background: rgba(var(--color-text-rgb), 0.1);
    flex-shrink: 0;
  }

  /* ── Tabs ── */
  .tabs-bar {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
  }

  .filters-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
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

  /* ── Stats grid ── */
  .stats-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .stat-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 14px 12px;
    text-align: center;
  }

  .stat-card-wide {
    grid-column: span 2;
  }

  .stat-value {
    font-size: 26px;
    font-weight: bold;
    color: var(--color-gold);
    line-height: 1;
    margin-bottom: 6px;
  }

  .stat-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.45);
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }

  /* ── History ── */

  /* ── Empty state ── */
</style>
