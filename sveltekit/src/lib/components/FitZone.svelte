<!--
  FitZone — zone qui se réduit pour laisser la place au reste de l'écran.

  La zone de jeu (plateau, boutons) passe en priorité : si la page est plus
  haute que l'écran, la zone prend d'abord la classe `tight` (la page y
  resserre son contenu : `:global(.fit-zone.tight) .ma-carte { … }`). Si ça
  ne suffit pas, elle rogne sa hauteur (jusqu'à `min` pixels) et son
  contenu défile à l'intérieur. L'élément marqué `aria-current="true"` (le
  joueur en cours) est ramené dans la partie visible à chaque changement.
  Un léger fondu en haut ou en bas indique qu'il reste du contenu caché.

  Usage :
    <FitZone min={110}>
      …cartes des joueurs…
    </FitZone>

  Si même rognée au minimum la page ne tient pas, elle défile normalement.
-->
<script>
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   * @property {number} [min]  hauteur minimale en pixels
   */

  /** @type {Props} */
  let { children, min = 110 } = $props();

  /** @type {HTMLDivElement|undefined} */
  let el = $state();
  /** @type {HTMLDivElement|undefined} */
  let inner = $state();
  /** Hauteur maximale (null : pas de limite). */
  let maxH = $state(null);
  let hiddenUp = $state(false);
  let hiddenDown = $state(false);

  function edges() {
    if (!el) return;
    hiddenUp = el.scrollTop > 1;
    hiddenDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  }

  /** Ramène l'élément en cours dans la partie visible de la zone. */
  function reveal(smooth = true) {
    if (!el) return;
    const current = el.querySelector('[aria-current="true"]');
    if (!current || el.scrollHeight <= el.clientHeight) return;
    const zone = el.getBoundingClientRect();
    const box = current.getBoundingClientRect();
    let delta = 0;
    // plus haut que la zone : on en montre le haut
    if (box.top < zone.top || box.height > zone.height) delta = box.top - zone.top - 4;
    else if (box.bottom > zone.bottom) delta = box.bottom - zone.bottom + 4;
    if (delta) el.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'instant' });
  }

  /** Dépassement de la page, zone dépliée, avec ou sans resserrement. */
  function measure(tight) {
    el.classList.toggle('tight', tight);
    return {
      overflow: document.documentElement.scrollHeight - window.innerHeight,
      natural: inner.offsetHeight
    };
  }

  function fit() {
    if (!el || !inner) return;
    // mesures sans affichage : la zone dépliée, puis resserrée si besoin
    const previous = el.style.maxHeight;
    el.style.maxHeight = 'none';
    let { overflow, natural } = measure(false);
    if (overflow > 0) ({ overflow, natural } = measure(true));
    el.style.maxHeight = previous;
    const next = overflow > 0 ? Math.max(min, natural - overflow) : null;
    if (next === null || next >= natural) maxH = null;
    else maxH = Math.floor(next);
    requestAnimationFrame(() => {
      edges();
      reveal(false);
    });
  }

  $effect(() => {
    if (!el || !inner) return;
    fit();
    const sizes = new ResizeObserver(() => fit());
    sizes.observe(inner);
    sizes.observe(document.body);
    window.addEventListener('resize', fit);
    const turns = new MutationObserver(() => reveal());
    turns.observe(inner, { subtree: true, attributeFilter: ['aria-current'] });
    return () => {
      sizes.disconnect();
      turns.disconnect();
      window.removeEventListener('resize', fit);
    };
  });
</script>

<div
  class="fit-zone"
  class:clipped={maxH !== null}
  class:hidden-up={hiddenUp}
  class:hidden-down={hiddenDown}
  style:max-height={maxH === null ? null : `${maxH}px`}
  bind:this={el}
  onscroll={edges}
>
  <div bind:this={inner}>
    {@render children?.()}
  </div>
</div>

<style>
  .fit-zone.clipped {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
  }
  /* la lueur de la carte en cours n'est pas coupée au bord */
  .fit-zone.clipped > div {
    padding: 4px 3px;
  }
  .fit-zone.clipped::-webkit-scrollbar {
    display: none;
  }
  /* fondu du côté où du contenu est caché */
  .fit-zone.hidden-down {
    mask-image: linear-gradient(to bottom, black calc(100% - 14px), transparent);
  }
  .fit-zone.hidden-up {
    mask-image: linear-gradient(to top, black calc(100% - 14px), transparent);
  }
  .fit-zone.hidden-up.hidden-down {
    mask-image: linear-gradient(
      to bottom,
      transparent,
      black 14px,
      black calc(100% - 14px),
      transparent
    );
  }
</style>
