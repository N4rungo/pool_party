<!--
  NextOrderDialog — « 🔀 Ordre de jeu » avant la partie suivante d'un match :
  garder l'ordre, ou le retirer au sort (le casseur ne change pas).

  Usage : <NextOrderDialog prompt={order} />, avec order = createOrderPrompt(session)
  (voir #lib/session/orderPrompt.svelte.js).
-->
<script>
  import { t } from 'svelte-i18n';
  import Overlay from './Overlay.svelte';

  /**
   * @typedef {Object} Props
   * @property {{ open: boolean, breaker: string, team: boolean,
   *              choose: (reshuffle: boolean, dontAsk?: boolean) => void }} prompt
   */

  /** @type {Props} */
  let { prompt } = $props();

  let dontAsk = $state(false);
  // case décochée à chaque ouverture
  $effect.pre(() => {
    if (prompt.open) dontAsk = false;
  });
</script>

<Overlay open={prompt.open} onclose={() => prompt.choose(false)}>
  <h2 class="order-title">{$t('match.orderTitle')}</h2>
  <div class="order-hint">
    {$t(prompt.team ? 'match.orderBreakerTeam' : 'match.orderBreaker', {
      values: { name: prompt.breaker }
    })}
  </div>
  <label class="order-dontask">
    <input type="checkbox" bind:checked={dontAsk} />
    {$t('match.orderDontAsk')}
  </label>
  {#snippet footer()}
    <button class="btn-main btn-gold" onclick={() => prompt.choose(true, dontAsk)}>
      {$t('match.orderNew')}
    </button>
    <button class="btn-main btn-gray" onclick={() => prompt.choose(false, dontAsk)}>
      {$t('match.orderKeep')}
    </button>
  {/snippet}
</Overlay>

<style>
  .order-title {
    text-align: center;
    margin-bottom: 6px;
  }
  .order-hint {
    text-align: center;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.75);
    margin-bottom: 14px;
  }
  .order-dontask {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.7);
  }
  .order-dontask input {
    width: 18px;
    height: 18px;
    accent-color: var(--color-gold);
  }
</style>
