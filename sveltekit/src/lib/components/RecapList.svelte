<!--
  Liste « récap joueurs » avec une cellule custom à droite (snippet `extra`).

  Utilisé en step3 récap (5-Ball, Casin, 14-1) et potentiellement
  pour des scoreboards (Killer, 5-Ball en jeu).

  Pour chaque joueur, affiche : emoji + nom + (extra à droite).
  Le snippet `extra` reçoit `player` et `i` pour personnaliser le contenu
  (ex. afficher des cœurs, un compteur, un sélecteur de target...).

  Usage simple (juste nom + emoji) :
    <RecapList {players} />

  Usage avec colonne extra (ex. score modifiable) :
    <RecapList {players}>
      {#snippet extra(player, i)}
        <NumberSelector bind:value={player.target} min={21} step={10} />
      {/snippet}
    </RecapList>

  Props :
   - players : tableau [{ name, ... }]
   - emojis  : tableau d'emojis (par défaut, on utilise la liste EMOJIS standard)
   - extra   : snippet (player, i) affiché à droite de chaque ligne
-->
<script>
  import { t } from 'svelte-i18n';

  const DEFAULT_EMOJIS = ['🟡', '🔵', '🔴', '⚪', '🟠', '🟣', '🟤', '🟢'];

  /** @type {{ players?: any[], emojis?: string[], extra?: import('svelte').Snippet<[any, number]> }} */
  let { players = [], emojis = DEFAULT_EMOJIS, extra } = $props();
</script>

<div class="recap-list">
  {#each players as player, i (i)}
    <div class="recap-row">
      <span class="recap-emoji">{emojis[i % emojis.length]}</span>
      <span class="recap-name">
        {player.name || $t('setup.defaultPlayer', { values: { n: i + 1 } })}
      </span>
      <div class="recap-extra">
        {@render extra?.(player, i)}
      </div>
    </div>
  {/each}
</div>

<style>
  .recap-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0;
  }

  .recap-row {
    background: rgba(0, 0, 0, 0.2);
    border-radius: 12px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
  }

  .recap-emoji {
    font-size: 20px;
    width: 28px;
    flex-shrink: 0;
    text-align: center;
  }

  .recap-name {
    flex: 1;
    color: #fff;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .recap-extra {
    flex-shrink: 0;
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
