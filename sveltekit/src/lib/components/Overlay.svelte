<script>
  import { t } from 'svelte-i18n';
  import { onBack } from '#lib/back.js';
  /**
   * @typedef {Object} Props
   * @property {boolean} [open]
   * @property {boolean} [dismissOnBackdrop]
   * @property {boolean} [showClose]
   * @property {import('svelte').Snippet} [children]
   * @property {import('svelte').Snippet} [footer]
   * @property {() => void} [onclose]
   */

  /** @type {Props} */
  let {
    open = false,
    dismissOnBackdrop = true,
    showClose = true,
    children,
    footer,
    onclose
  } = $props();

  function close() {
    onclose?.();
  }

  // Bouton retour d'Android : ferme la fenêtre, si elle peut l'être.
  $effect(() => {
    if (open && onclose && (showClose || dismissOnBackdrop)) return onBack(close);
  });

  function onBackdropClick(e) {
    if (dismissOnBackdrop && e.target === e.currentTarget) close();
  }
</script>

{#if open}
  <div class="overlay" onclick={onBackdropClick} role="presentation">
    <div class="popup-box" role="dialog" aria-modal="true">
      <div class="popup-body">
        {#if showClose}
          <button class="overlay-close" onclick={close} aria-label={$t('common.close')}>✕</button>
        {/if}
        {@render children?.()}
      </div>
      {#if footer}
        <div class="popup-footer">
          {@render footer?.()}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.82);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 300;
    backdrop-filter: blur(4px);
  }

  .popup-box {
    background: linear-gradient(160deg, var(--color-pool-mid), var(--color-pool-dark));
    border: 2px solid var(--color-gold);
    border-radius: 20px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
    width: min(92vw, 520px);
    max-height: min(94vh, calc(100vh - 40px));
    overflow: hidden;
    position: relative;
    text-align: left;
    display: flex;
    flex-direction: column;
  }

  .popup-body {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
    padding: 22px;
  }

  .overlay-close {
    position: sticky;
    top: 0;
    margin-left: auto;
    margin-bottom: 8px;
    display: block;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(var(--color-text-rgb), 0.2);
    color: white;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    font-size: 16px;
    cursor: pointer;
    line-height: 1;
    z-index: 1;
  }
  .overlay-close:hover {
    background: rgba(0, 0, 0, 0.6);
  }

  .popup-footer {
    flex-shrink: 0;
    padding: 12px 22px 22px;
    background: var(--color-pool-dark);
    position: relative;
    z-index: 1;
    text-align: center;
  }

  .popup-footer::before {
    content: '';
    position: absolute;
    top: -24px;
    left: 0;
    right: 0;
    height: 24px;
    background: linear-gradient(to bottom, transparent, var(--color-pool-dark));
    pointer-events: none;
  }
</style>
