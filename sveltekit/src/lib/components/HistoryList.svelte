<!--
  Liste de parties de l'historique, de la plus récente à la plus ancienne.
  Un appui sur une partie déplie son détail : joueurs dans l'ordre
  d'arrivée, avec score et meilleur break quand ils ont un sens (GAME_STATS).

  - Sans profileId (onglet Historique des stats) : la ligne montre le
    vainqueur.
  - Avec profileId (fiche d'un joueur) : son score et ✓ s'il a gagné.
  Affichage par pages (PAGE parties, puis « Voir plus »).
-->
<script>
  import { t, locale } from 'svelte-i18n';
  import { own } from '#lib/stores/persisted.js';
  import { GAMES } from '#lib/games.js';
  import { medal } from '#lib/games/places.js';
  import { entryRanking, hasStat } from '#lib/utils/stats.js';

  /** @type {{ entries: any[], profileId?: string | null }} */
  let { entries, profileId = null } = $props();

  const PAGE = 50;
  let shown = $state(PAGE);
  let openId = $state(/** @type {string | null} */ (null));

  let visible = $derived(entries.slice(0, shown));

  let dateLocale = $derived($locale?.startsWith('en') ? 'en-GB' : 'fr-FR');

  function fmtDate(ts) {
    const d = new Date(ts);
    const day = d.toLocaleDateString(dateLocale, {
      day: 'numeric',
      month: 'short',
      year: '2-digit'
    });
    if (profileId) return day;
    return `${day} · ${d.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })}`;
  }

  const gameName = (id) => GAMES.find((g) => g.id === id)?.name ?? id;

  function nameOf(entry) {
    return entry.players.find((p) => p.profileId === profileId)?.name ?? null;
  }

  function isWinner(entry) {
    const name = nameOf(entry);
    return name !== null && entry.winners.includes(name);
  }

  function playerScore(entry) {
    if (!hasStat(entry.gameId, 'history')) return null;
    const v = own(entry.scores, nameOf(entry));
    return typeof v === 'number' ? v : null;
  }

  /** Vainqueur(s) de la partie, ou égalité (tout le monde a gagné). */
  function winnersText(entry) {
    if (entry.winners.length > 1 && entry.winners.length === entry.players.length)
      return $t('stats.history.draw');
    return entry.winners.join(' & ');
  }

  const toggle = (id) => (openId = openId === id ? null : id);
</script>

<div class="history-list">
  {#each visible as entry (entry.id)}
    {@const open = openId === entry.id}
    {@const win = profileId ? isWinner(entry) : false}
    <div class="history-item" class:open>
      <button
        class="history-row"
        class:win-row={win}
        aria-expanded={open}
        onclick={() => toggle(entry.id)}
      >
        <span class="history-date">{fmtDate(entry.playedAt)}</span>
        <span class="history-game">{gameName(entry.gameId)}</span>
        {#if profileId}
          {@const score = playerScore(entry)}
          {#if score !== null}
            <span class="history-score">{score}</span>
          {/if}
          <span class="history-result" class:result-win={win} class:result-loss={!win}>
            {win ? '✓' : '·'}
          </span>
        {:else}
          <span class="history-winners">🏆 {winnersText(entry)}</span>
        {/if}
        <span class="history-chevron" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      {#if open}
        {@const rows = entryRanking(entry)}
        {@const hasScore = rows.some((r) => r.score !== null)}
        {@const hasBreak = rows.some((r) => r.breakMax !== null)}
        <div class="history-detail">
          {#each rows as r (r.name)}
            <div class="detail-row" class:detail-winner={r.winner}>
              <span class="detail-place">
                {r.place ? (r.place <= 3 ? medal(r.place) : r.place) : r.winner ? '🏆' : ''}
              </span>
              <span class="detail-name">{r.name}</span>
              {#if hasBreak}
                <span class="detail-break" title={$t('stats.sort.maxBreak')}>
                  {r.breakMax !== null ? `🏅 ${r.breakMax}` : ''}
                </span>
              {/if}
              {#if hasScore}
                <span class="detail-score">{r.score ?? ''}</span>
              {/if}
            </div>
          {/each}
          {#if hasScore || hasBreak}
            <div class="detail-legend">
              {[
                hasScore
                  ? $t('stats.gameScore.' + entry.gameId, {
                      default: $t('stats.gameScore.default')
                    })
                  : null,
                hasBreak ? '🏅 ' + $t('stats.sort.maxBreak') : null
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/each}

  {#if entries.length > shown}
    <button class="history-more" onclick={() => (shown += PAGE)}>
      {$t('stats.history.showMore', { values: { n: entries.length - shown } })}
    </button>
  {/if}
</div>

<style>
  .history-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .history-item {
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.06);
    border-radius: 10px;
    overflow: hidden;
  }
  .history-item.open {
    border-color: rgba(var(--color-text-rgb), 0.15);
  }

  .history-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    background: none;
    border: none;
    color: inherit;
    font-family: inherit;
    text-align: left;
    padding: 9px 12px;
    font-size: 13px;
    cursor: pointer;
  }

  .history-row.win-row {
    background: rgba(var(--color-gold-rgb), 0.04);
  }
  .history-item:has(.win-row) {
    border-color: rgba(var(--color-gold-rgb), 0.2);
  }

  .history-date {
    color: rgba(var(--color-text-rgb), 0.4);
    font-size: 11px;
    white-space: nowrap;
    flex-shrink: 0;
    min-width: 60px;
  }

  .history-game {
    flex: 1;
    min-width: 0;
    color: rgba(var(--color-text-rgb), 0.8);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .history-winners {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 45%;
    color: var(--color-gold-light);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .history-score {
    color: rgba(var(--color-text-rgb), 0.5);
    font-size: 12px;
  }

  .history-result {
    font-size: 16px;
    flex-shrink: 0;
    width: 20px;
    text-align: center;
  }

  .result-win {
    color: var(--color-gold);
    font-weight: bold;
  }

  .result-loss {
    color: rgba(var(--color-text-rgb), 0.25);
  }

  .history-chevron {
    flex-shrink: 0;
    color: rgba(var(--color-text-rgb), 0.35);
    font-size: 11px;
  }

  .history-detail {
    padding: 2px 12px 10px;
    border-top: 1px solid rgba(var(--color-text-rgb), 0.06);
  }

  .detail-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.8);
  }
  .detail-row + .detail-row {
    border-top: 1px solid rgba(var(--color-text-rgb), 0.04);
  }
  .detail-winner {
    color: var(--color-gold-light);
    font-weight: bold;
  }

  .detail-place {
    width: 22px;
    flex-shrink: 0;
    text-align: center;
  }

  .detail-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .detail-break {
    min-width: 48px;
    text-align: right;
    font-size: 12px;
    font-weight: normal;
    color: rgba(var(--color-text-rgb), 0.6);
  }

  .detail-score {
    min-width: 36px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .detail-legend {
    margin-top: 4px;
    text-align: right;
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.35);
  }

  .history-more {
    margin-top: 6px;
    padding: 10px;
    border-radius: 10px;
    border: 1px dashed rgba(var(--color-text-rgb), 0.2);
    background: none;
    color: rgba(var(--color-text-rgb), 0.7);
    font-family: inherit;
    font-size: 13px;
    cursor: pointer;
  }
</style>
