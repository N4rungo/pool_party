<!--
  Choix unique parmi quelques valeurs courtes (périodes), en barre
  segmentée : toutes visibles, un seul toucher.
-->
<script>
  /** @type {{ options: { id: string, label: string }[], value: string, label: string }} */
  let { options, value = $bindable(), label } = $props();
</script>

<div class="segmented" role="group" aria-label={label}>
  {#each options as o (o.id)}
    <button
      class:active={value === o.id}
      aria-pressed={value === o.id}
      onclick={() => (value = o.id)}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    border-radius: 10px;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.2);
  }
  button {
    flex: 1;
    min-width: 0;
    padding: 7px 0;
    border: none;
    background: none;
    color: rgba(var(--color-text-rgb), 0.65);
    font-family: inherit;
    font-size: 13px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background 0.12s,
      color 0.12s;
  }
  button + button {
    border-left: 1px solid rgba(var(--color-text-rgb), 0.1);
  }
  button.active {
    background: rgba(var(--color-gold-rgb), 0.18);
    color: var(--color-gold);
    font-weight: bold;
  }
</style>
