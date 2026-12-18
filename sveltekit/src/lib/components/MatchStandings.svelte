<!--
  Classement d'un match (rang, nom, points), partagé par les fenêtres de match :
  infos en cours de match, récap entre deux parties, récap final.

  Props :
    - rows        : [{ name, pts, highlight }] dans l'ordre du classement ;
                    pts est le texte affiché à droite (« 2 victoires », « 1 / 3 »…),
                    highlight met la ligne en doré (meneur, vainqueur)
    - gap         : espace entre les lignes, en px
    - marginBottom: marge sous le tableau, en px
    - boldPts     : points en gras sur toutes les lignes (sinon seulement en doré)
-->
<script>
  /** @type {{ rows: Array<{ name: string, pts: string, highlight: boolean }>, gap?: number, marginBottom?: number, boldPts?: boolean }} */
  let { rows, gap = 5, marginBottom = 0, boldPts = false } = $props();
</script>

<div class="standings-table" style="gap: {gap}px; margin-bottom: {marginBottom}px">
  {#each rows as row, i (i)}
    <div class="standings-row" class:highlight={row.highlight} class:bold-pts={boldPts}>
      <span class="standings-rank">{i + 1}</span>
      <span class="standings-name">{row.name}</span>
      <span class="standings-pts">{row.pts}</span>
    </div>
  {/each}
</div>

<style>
  .standings-table {
    display: flex;
    flex-direction: column;
  }

  .standings-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.06);
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 14px;
  }

  .standings-row.highlight {
    background: rgba(var(--color-gold-rgb), 0.1);
    border-color: rgba(var(--color-gold-rgb), 0.4);
  }

  .standings-rank {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.4);
    width: 18px;
    text-align: center;
    flex-shrink: 0;
  }

  .standings-name {
    flex: 1;
    text-align: left;
    color: white;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .standings-row.highlight .standings-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .standings-pts {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.7);
    white-space: nowrap;
  }

  .standings-row.bold-pts .standings-pts,
  .standings-row.highlight .standings-pts {
    font-weight: bold;
  }

  .standings-row.highlight .standings-pts {
    color: var(--color-gold);
  }
</style>
