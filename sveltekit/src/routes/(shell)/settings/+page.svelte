<script>
  import { resolve } from '$app/paths';
  import { slide } from 'svelte/transition';
  import {
    historyStore,
    PERIODS,
    deleteHistoryBefore,
    deleteHistoryForGame,
    clearAllHistory
  } from '#lib/stores/history.js';
  import { GAMES } from '#lib/games.js';
  import { askConfirm } from '#lib/stores/confirm.js';
  import FlagIcon from '#lib/components/FlagIcon.svelte';
  import { t, locale } from 'svelte-i18n';
  import { setLang } from '#lib/i18n/index.js';
  import { themeStore, THEMES } from '#lib/stores/theme.js';
  import { deviceSettings } from '#lib/stores/deviceSettings.js';
  import Switch from '#lib/components/Switch.svelte';

  const LANGS = [
    { id: 'fr', label: 'Français' },
    { id: 'en', label: 'English' }
  ];

  // ── Nettoyage par ancienneté ─────────────────────────────────────────
  let cleanPeriodId = $state('30d');

  async function handleClearBefore() {
    const period = PERIODS.find((p) => p.id === cleanPeriodId);
    if (!period?.days) return;
    const cutoff = Date.now() - period.days * 24 * 60 * 60 * 1000;
    const count = $historyStore.filter((e) => e.playedAt < cutoff).length;
    if (!count) return;
    if (
      await askConfirm(
        $t('settings.confirmDeleteBefore', {
          values: { count, period: period.label.toLowerCase() }
        }),
        {
          icon: '📅',
          confirmLabel: $t('settings.delete'),
          cancelLabel: $t('common.cancel')
        }
      )
    ) {
      deleteHistoryBefore(cutoff);
    }
  }

  // ── Nettoyage par jeu ────────────────────────────────────────────────
  let cleanGameId = $state(GAMES[0].id);

  async function handleClearGame() {
    const game = GAMES.find((g) => g.id === cleanGameId);
    const count = $historyStore.filter((e) => e.gameId === cleanGameId).length;
    if (!count) return;
    if (
      await askConfirm($t('settings.confirmDeleteGame', { values: { count, game: game?.name } }), {
        icon: '🎱',
        confirmLabel: $t('settings.delete'),
        cancelLabel: $t('common.cancel')
      })
    ) {
      deleteHistoryForGame(cleanGameId);
    }
  }

  // ── Tout effacer ─────────────────────────────────────────────────────
  async function handleClearAll() {
    const count = $historyStore.length;
    if (!count) return;
    if (
      await askConfirm(
        $t('settings.confirmDeleteAll', { values: { count, s: count > 1 ? 's' : '' } }),
        {
          icon: '💥',
          confirmLabel: $t('settings.confirmDeleteAllBtn'),
          cancelLabel: $t('common.cancel')
        }
      )
    ) {
      clearAllHistory();
    }
  }

  // ── Accordéons ───────────────────────────────────────────────────────
  let historyOpen = $state(false);
  let themeOpen = $state(false);
  let langOpen = $state(false);

  function selectTheme(id) {
    themeStore.set(id);
    themeOpen = false;
  }

  function selectLang(id) {
    setLang(id);
    langOpen = false;
  }

  let currentTheme = $derived(THEMES.find((t) => t.id === $themeStore) ?? THEMES[0]);
  let currentLang = $derived(LANGS.find((l) => l.id === $locale) ?? LANGS[0]);

  let PERIOD_SHORT = $derived({
    '7d': $t('stats.periods.7d'),
    '30d': $t('stats.periods.30d'),
    '6m': $t('stats.periods.6m'),
    all: $t('stats.periods.all')
  });
</script>

<div class="page">
  <!-- ── Pendant les parties ── -->
  <div class="section-label">{$t('settings.duringGames')}</div>

  <div class="setting-block">
    <Switch
      checked={$deviceSettings.keepAwake}
      label={$t('settings.keepAwake')}
      description={$t('settings.keepAwakeDesc')}
      onchange={(v) => deviceSettings.set('keepAwake', v)}
    />
    <Switch
      checked={$deviceSettings.vibration}
      label={$t('settings.vibration')}
      description={$t('settings.vibrationDesc')}
      onchange={(v) => deviceSettings.set('vibration', v)}
    />
  </div>

  <!-- ── Historique ── -->
  <div class="section-label" style="margin-top: 12px">{$t('settings.history')}</div>

  <div class="setting-block setting-block-picker" class:open={historyOpen}>
    <button
      class="picker-current"
      onclick={() => (historyOpen = !historyOpen)}
      aria-expanded={historyOpen}
      aria-controls="history-options"
    >
      <span class="picker-icon" aria-hidden="true">🗂️</span>
      <span class="picker-text">
        <span class="picker-label">{$t('settings.manageHistory')}</span>
        <span class="picker-sub">
          {$t('settings.historyCount', { values: { count: $historyStore.length } })}
        </span>
      </span>
      <span class="picker-chevron" class:rotated={historyOpen}>›</span>
    </button>

    {#if historyOpen}
      <div id="history-options" class="history-options" transition:slide={{ duration: 180 }}>
        <div class="history-option">
          <div class="setting-desc">{$t('settings.deleteOlderThan')}</div>
          <div class="pill-group">
            {#each PERIODS.filter((p) => p.days) as p}
              <button
                class="pill"
                class:active={cleanPeriodId === p.id}
                onclick={() => (cleanPeriodId = p.id)}
              >
                {PERIOD_SHORT[p.id]}
              </button>
            {/each}
          </div>
          <button class="btn-action" onclick={handleClearBefore}>{$t('settings.delete')}</button>
        </div>

        <div class="history-option">
          <div class="setting-desc">{$t('settings.deleteByGame')}</div>
          <div class="pill-group wrap">
            {#each GAMES as g}
              <button
                class="pill"
                class:active={cleanGameId === g.id}
                onclick={() => (cleanGameId = g.id)}
              >
                {g.name}
              </button>
            {/each}
          </div>
          <button class="btn-action" onclick={handleClearGame}>{$t('settings.delete')}</button>
        </div>

        <div class="history-option">
          <button class="btn-danger" onclick={handleClearAll}>{$t('settings.deleteAll')}</button>
        </div>
      </div>
    {/if}
  </div>

  <!-- ── Thèmes ── -->
  <div class="section-label" style="margin-top: 12px">{$t('settings.themes')}</div>

  <div class="setting-block setting-block-picker" class:open={themeOpen}>
    {#if !themeOpen}
      <!-- Thème actif — clic pour ouvrir -->
      <button
        class="picker-current"
        onclick={() => (themeOpen = true)}
        aria-label={$t('settings.changeTheme')}
      >
        <span class="color-rect" style="background:{currentTheme.pool}"></span>
        <span class="picker-label">{$t(`settings.themeNames.${currentTheme.id}`)}</span>
        <span class="picker-chevron">›</span>
      </button>
    {:else}
      <!-- Grille de tous les thèmes -->
      <div class="color-grid">
        {#each THEMES as theme}
          <button
            class="color-tile"
            class:selected={theme.id === $themeStore}
            onclick={() => selectTheme(theme.id)}
            aria-label={$t(`settings.themeNames.${theme.id}`)}
            style="background:{theme.pool}"
          >
            {#if theme.id === $themeStore}
              <span class="tile-check">✓</span>
            {/if}
            <span class="tile-label">{$t(`settings.themeNames.${theme.id}`)}</span>
          </button>
        {/each}
      </div>
      <button class="btn-action close-btn" onclick={() => (themeOpen = false)}>✕</button>
    {/if}
  </div>

  <!-- ── Langue ── -->
  <div class="section-label">{$t('settings.language')}</div>

  <div class="setting-block setting-block-picker" class:open={langOpen}>
    {#if !langOpen}
      <!-- Langue active — clic pour ouvrir -->
      <button
        class="picker-current"
        onclick={() => (langOpen = true)}
        aria-label={$t('settings.changeLanguage')}
      >
        <FlagIcon lang={currentLang.id} size={32} />
        <span class="picker-label">{currentLang.label}</span>
        <span class="picker-chevron">›</span>
      </button>
    {:else}
      <!-- Toutes les langues -->
      <div class="lang-list">
        {#each LANGS as lang}
          <button
            class="lang-row"
            class:active={$locale === lang.id}
            onclick={() => selectLang(lang.id)}
            aria-pressed={$locale === lang.id}
          >
            <FlagIcon lang={lang.id} size={36} />
            <span class="lang-name">{lang.label}</span>
            {#if $locale === lang.id}
              <span class="lang-check">✓</span>
            {/if}
          </button>
        {/each}
      </div>
      <button class="btn-action close-btn" onclick={() => (langOpen = false)}>✕</button>
    {/if}
  </div>

  <!-- ── À propos ── -->
  <div class="section-label" style="margin-top: 12px">{$t('settings.about')}</div>
  <a class="setting-block setting-link" href={resolve('/(shell)/privacy')}>
    <span>{$t('privacy.link')}</span>
    <span class="picker-chevron">›</span>
  </a>
</div>

<style>
  .section-label {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-top: 4px;
  }

  .setting-block {
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .setting-link {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    color: inherit;
    text-decoration: none;
  }

  /* ── Historique (accordéon) ── */
  .picker-icon {
    width: 48px;
    text-align: center;
    font-size: 24px;
    flex-shrink: 0;
  }

  .picker-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .picker-sub {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  .picker-chevron.rotated {
    transform: rotate(90deg);
  }

  .history-options {
    display: flex;
    flex-direction: column;
  }

  .history-option {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 4px;
    border-top: 1px solid rgba(var(--color-text-rgb), 0.08);
  }

  .history-option:last-child {
    padding-bottom: 4px;
  }

  /* ── Picker (thèmes & langue) ── */
  .setting-block-picker {
    padding: 10px;
  }

  .picker-current {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    color: white;
    padding: 4px 2px;
    -webkit-tap-highlight-color: transparent;
    text-align: left;
  }

  .picker-label {
    flex: 1;
    font-size: 15px;
    font-weight: 600;
  }

  .picker-chevron {
    font-size: 20px;
    color: rgba(var(--color-text-rgb), 0.35);
    line-height: 1;
    transition: transform 0.2s;
  }

  /* ── Thèmes : rectangle de couleur unique (collapsed) ── */
  .color-rect {
    width: 48px;
    height: 32px;
    border-radius: 8px;
    border: 2px solid rgba(var(--color-text-rgb), 0.25);
    flex-shrink: 0;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
  }

  /* ── Thèmes : grille de tuiles (expanded) ── */
  .color-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .color-tile {
    position: relative;
    height: 64px;
    border-radius: 10px;
    border: 2px solid rgba(255, 255, 255, 0.15);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    padding-bottom: 6px;
    overflow: hidden;
    transition:
      border-color 0.15s,
      transform 0.1s;
    -webkit-tap-highlight-color: transparent;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  }

  .color-tile.selected {
    border-color: var(--color-gold);
    border-width: 2.5px;
  }

  .color-tile:active {
    transform: scale(0.95);
  }

  .tile-check {
    position: absolute;
    top: 6px;
    right: 8px;
    font-size: 14px;
    font-weight: bold;
    color: white;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 1);
  }

  .tile-label {
    font-size: 11px;
    font-weight: bold;
    color: rgba(255, 255, 255, 0.92);
    text-shadow:
      0 1px 5px rgba(0, 0, 0, 1),
      0 0 8px rgba(0, 0, 0, 0.8);
    letter-spacing: 0.3px;
    text-transform: uppercase;
  }

  /* ── Langue ── */
  .lang-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .lang-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    background: rgba(0, 0, 0, 0.15);
    border: 1.5px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 10px;
    padding: 10px 12px;
    cursor: pointer;
    font-family: inherit;
    color: rgba(var(--color-text-rgb), 0.6);
    transition:
      background 0.12s,
      border-color 0.12s,
      color 0.12s;
    -webkit-tap-highlight-color: transparent;
    text-align: left;
  }

  .lang-row.active {
    background: rgba(var(--color-gold-rgb), 0.12);
    border-color: rgba(var(--color-gold-rgb), 0.5);
    color: var(--color-gold);
  }

  .lang-row:not(.active):hover {
    background: rgba(var(--color-text-rgb), 0.05);
    border-color: rgba(var(--color-text-rgb), 0.15);
    color: rgba(var(--color-text-rgb), 0.85);
  }

  .lang-name {
    flex: 1;
    font-size: 15px;
    font-weight: 600;
  }

  .lang-check {
    font-size: 16px;
    color: var(--color-gold);
  }

  /* ── Commun ── */
  .setting-desc {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
  }

  .btn-action {
    align-self: flex-start;
    background: rgba(var(--color-text-rgb), 0.08);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    border-radius: 10px;
    color: rgba(var(--color-text-rgb), 0.7);
    font-family: inherit;
    font-size: 13px;
    padding: 8px 16px;
    cursor: pointer;
    transition: background 0.12s;
    -webkit-tap-highlight-color: transparent;
  }

  .btn-action:hover {
    background: rgba(var(--color-text-rgb), 0.12);
  }

  .close-btn {
    align-self: center;
    margin-top: 2px;
  }

  .btn-danger {
    width: 100%;
    background: rgba(200, 30, 30, 0.25);
    border: 1.5px solid rgba(200, 30, 30, 0.55);
    border-radius: 10px;
    color: #d43030;
    font-family: inherit;
    font-size: 14px;
    font-weight: bold;
    padding: 12px;
    cursor: pointer;
    transition: background 0.12s;
    -webkit-tap-highlight-color: transparent;
  }

  .btn-danger:hover {
    background: rgba(200, 30, 30, 0.35);
  }
</style>
