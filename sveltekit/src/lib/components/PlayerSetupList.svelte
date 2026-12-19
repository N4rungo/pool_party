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
-->
<script>
  import PlayerPicker from './PlayerPicker.svelte';

  /**
   * @typedef {Object} Props
   * @property {any} [picks]
   * @property {number} [count]
   */

  /** @type {Props} */
  let { picks = $bindable([]), count = 2 } = $props();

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
    <PlayerPicker
      bind:value={picks[i]}
      index={i}
      exclude={selectedIds.filter((id) => id !== pick.profileId)}
      excludeNames={selectedNames.filter((n) => n !== pick.name.trim().toLowerCase())}
    />
  {/each}
</div>

<style>
  .player-setup-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
</style>
