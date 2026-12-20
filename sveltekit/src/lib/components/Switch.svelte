<!-- Interrupteur on/off accessible (role="switch"), à côté de son libellé. -->
<script>
  /** @type {{ checked: boolean, label: string, description?: string, onchange: (v: boolean) => void }} */
  let { checked, label, description = '', onchange } = $props();
</script>

<label class="switch-row">
  <span class="switch-text">
    <span class="switch-label">{label}</span>
    {#if description}<span class="switch-desc">{description}</span>{/if}
  </span>
  <button
    type="button"
    class="toggle-track"
    class:on={checked}
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onclick={() => onchange(!checked)}
  >
    <span class="toggle-thumb"></span>
  </button>
</label>

<style>
  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    cursor: pointer;
  }

  .switch-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .switch-label {
    font-size: 15px;
    color: rgba(var(--color-text-rgb), 0.9);
  }

  .switch-desc {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  .toggle-track {
    width: 46px;
    height: 26px;
    padding: 0;
    border-radius: 13px;
    background: rgba(var(--color-text-rgb), 0.15);
    border: 1px solid rgba(var(--color-text-rgb), 0.25);
    position: relative;
    flex-shrink: 0;
    cursor: pointer;
    transition:
      background 0.2s,
      border-color 0.2s;
  }

  .toggle-track.on {
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    border-color: var(--color-gold);
  }

  .toggle-thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
    transition: transform 0.2s;
  }

  .toggle-track.on .toggle-thumb {
    transform: translateX(20px);
  }
</style>
