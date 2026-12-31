<!--
  Choix unique en pilules, sur une seule ligne qu'on fait glisser du doigt
  (jeux, tris). Un fondu sur le bord indique qu'il reste des choix cachés,
  et la ligne défile pour garder le choix actif visible.
-->
<script>
  /** @type {{ options: { id: string, label: string }[], value: string, label: string }} */
  let { options, value = $bindable(), label } = $props();

  let row = $state(/** @type {HTMLElement | undefined} */ (undefined));
  let fadeLeft = $state(false);
  let fadeRight = $state(false);

  function updateFades() {
    if (!row) return;
    fadeLeft = row.scrollLeft > 2;
    fadeRight = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
  }

  // garde le choix actif visible (au départ, quand il change, ou quand
  // la liste change : les tris dépendent du jeu)
  $effect(() => {
    void value;
    void options;
    const active = row?.querySelector('.pill.active');
    if (!row) return;
    if (!(active instanceof HTMLElement)) return updateFades();
    const left = active.offsetLeft;
    const right = left + active.offsetWidth;
    const margin = 24;
    if (left < row.scrollLeft + margin) row.scrollLeft = Math.max(0, left - margin);
    else if (right > row.scrollLeft + row.clientWidth - margin)
      row.scrollLeft = right - row.clientWidth + margin;
    updateFades();
  });

  $effect(() => {
    if (!row) return;
    const observer = new ResizeObserver(updateFades);
    observer.observe(row);
    return () => observer.disconnect();
  });
</script>

<div
  class="chip-scroller"
  class:fade-left={fadeLeft}
  class:fade-right={fadeRight}
  role="group"
  aria-label={label}
  bind:this={row}
  onscroll={updateFades}
>
  {#each options as o (o.id)}
    <button
      class="pill"
      class:active={value === o.id}
      aria-pressed={value === o.id}
      onclick={() => (value = o.id)}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .chip-scroller {
    position: relative;
    display: flex;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
    /* le doigt fait glisser la ligne, la page ne bouge pas de côté */
    overscroll-behavior-x: contain;
    --fade-l: 0px;
    --fade-r: 0px;
    mask-image: linear-gradient(
      90deg,
      transparent 0,
      #000 var(--fade-l),
      #000 calc(100% - var(--fade-r)),
      transparent 100%
    );
  }
  .chip-scroller::-webkit-scrollbar {
    display: none;
  }
  .chip-scroller.fade-left {
    --fade-l: 32px;
  }
  .chip-scroller.fade-right {
    --fade-r: 56px;
  }
  .pill {
    flex-shrink: 0;
    padding: 7px 12px;
    font-size: 13px;
  }
</style>
