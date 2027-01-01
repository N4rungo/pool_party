<!--
  PlayerSetupList — saisie des noms des joueurs, avec support des profils.

  Gère un tableau de picks { name, profileId } pour N joueurs.
  La liste de picks est distincte des données jeu-spécifiques (lives, target, etc.)
  qui restent dans setupPlayers de la page parente.

  Usage :
    <PlayerSetupList bind:picks count={3} />

  Props :
    picks  : { name: string, profileId: string|null }[]  (bind)
    count  : number — nombre de slots joueurs
    teams  : (0|1)[] — équipe de chaque joueur, pour afficher le bouton A / B
             (facultatif ; avec ontoggle(i) appelé au clic)
-->
<script>
  import PlayerPicker from './PlayerPicker.svelte';

  /**
   * @typedef {Object} Props
   * @property {any} [picks]
   * @property {number} [count]
   * @property {number[]|null} [teams]
   * @property {(i: number) => void} [ontoggle]
   * @property {string} [toggleTitle]
   */

  /** @type {Props} */
  let { picks = $bindable([]), count = 2, teams = null, ontoggle, toggleTitle = '' } = $props();

  // Synchronise la longueur de picks avec count
  $effect.pre(() => {
    if (picks.length !== count) {
      picks = Array.from({ length: count }, (_, i) => ({
        name: picks[i]?.name ?? '',
        profileId: picks[i]?.profileId ?? null
      }));
    }
  });

  // profileIds déjà sélectionnés (pour exclure des autres pickers)
  let selectedIds = $derived(picks.map((p) => p.profileId).filter(Boolean));
  // noms déjà sélectionnés (pour bloquer les doublons nom — profil OU invité)
  let selectedNames = $derived(picks.map((p) => p.name.trim().toLowerCase()).filter(Boolean));
</script>

<div class="player-setup-list">
  {#each picks as pick, i}
    <div class="player-row">
      <div class="picker-wrap">
        <PlayerPicker
          bind:value={picks[i]}
          index={i}
          exclude={selectedIds.filter((id) => id !== pick.profileId)}
          excludeNames={selectedNames.filter((n) => n !== pick.name.trim().toLowerCase())}
        />
      </div>
      {#if teams && pick.name}
        <button
          class="team-toggle"
          class:team-a={teams[i] === 0}
          class:team-b={teams[i] === 1}
          onclick={() => ontoggle?.(i)}
          title={toggleTitle}
        >
          {teams[i] === 0 ? 'A' : 'B'}
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .player-setup-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .player-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .picker-wrap {
    flex: 1;
    min-width: 0;
  }

  /* Équipe du joueur (A bleue, B rouge) */
  .team-toggle {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 12px;
    border: 2px solid transparent;
    font-size: 15px;
    font-weight: bold;
    font-family: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .team-toggle.team-a {
    background: rgba(33, 150, 243, 0.2);
    border-color: rgba(33, 150, 243, 0.55);
    color: #64b5f6;
  }

  .team-toggle.team-b {
    background: rgba(229, 57, 53, 0.2);
    border-color: rgba(229, 57, 53, 0.55);
    color: #ef9a9a;
  }
</style>
