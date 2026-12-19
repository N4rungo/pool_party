<script>
  import Overlay from './Overlay.svelte';
  import { t } from 'svelte-i18n';

  /**
   * @typedef {Object} Props
   * @property {boolean} [open]
   * @property {string} [trophy]
   * @property {string} [name]
   * @property {string} [sub]
   * @property {boolean} [canUndo]
   * @property {import('svelte').Snippet} [children]
   * @property {() => void} [onundo]
   * @property {() => void} [onreplay]
   * @property {() => void} [onnewgame]
   */

  /** @type {Props} */
  let {
    open = false,
    trophy = '🏆',
    name = '',
    sub = '',
    canUndo = true,
    children,
    onundo,
    onreplay,
    onnewgame
  } = $props();
</script>

<Overlay {open} dismissOnBackdrop={false} showClose={false}>
  <div class="win-content">
    <div class="win-trophy">{trophy}</div>
    <div class="win-name">{name}</div>
    {#if sub}<div class="win-sub">{sub}</div>{/if}

    {@render children?.()}
  </div>

  {#snippet footer()}
    <button class="btn-main btn-gray win-undo" disabled={!canUndo} onclick={() => onundo?.()}>
      {$t('win.undo')}
    </button>
    <button class="btn-main btn-gold" onclick={() => onreplay?.()}>
      {$t('win.replay')}
    </button>
    <button class="btn-main btn-gray" onclick={() => onnewgame?.()}>
      {$t('win.newGame')}
    </button>
  {/snippet}
</Overlay>

<style>
  .win-content {
    text-align: center;
  }
  .win-trophy {
    font-size: 48px;
    line-height: 1;
    margin-bottom: 8px;
  }
  .win-name {
    font-size: 26px;
    font-weight: bold;
    color: var(--color-gold);
    margin-bottom: 4px;
  }
  .win-sub {
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.7);
    margin-bottom: 16px;
  }
  .win-undo:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .win-undo {
    margin-bottom: 16px;
  }
</style>
