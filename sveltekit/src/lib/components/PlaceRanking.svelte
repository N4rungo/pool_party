<!--
  Classement affiché sur l'écran de victoire, pour une partie qui peut
  continuer après le premier vainqueur : les joueurs arrivés avec leur
  médaille, puis les autres. `highlight` : le joueur qui vient d'arriver.
-->
<script>
  import { medal } from '#lib/games/places.js';

  /** @type {{ rows: { name: string, place?: number, score: string }[], highlight?: string }} */
  let { rows, highlight = '' } = $props();
</script>

{#if rows.length > 2}
  <div class="place-ranking">
    {#each rows as row, i (row.name)}
      <div class="place-row" class:highlight={row.name === highlight} class:pending={!row.place}>
        <span class="place-medal">{row.place ? medal(row.place) : i + 1}</span>
        <span class="place-name">{row.name}</span>
        <span class="place-score">{row.score}</span>
      </div>
    {/each}
  </div>
{/if}

<style>
  .place-ranking {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 14px;
    text-align: left;
  }
  .place-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.22);
    font-size: 14px;
  }
  .place-row.highlight {
    border: 1px solid rgba(var(--color-gold-rgb), 0.6);
    background: rgba(var(--color-gold-rgb), 0.12);
    color: var(--color-gold-light);
    font-weight: bold;
  }
  .place-row.pending {
    color: rgba(var(--color-text-rgb), 0.6);
  }
  .place-medal {
    width: 24px;
    text-align: center;
  }
  .place-name {
    flex: 1;
  }
  .place-score {
    font-variant-numeric: tabular-nums;
  }
</style>
