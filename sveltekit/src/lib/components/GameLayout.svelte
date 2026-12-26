<!--
  Layout commun pour les écrans de jeu (pattern A — UX phase 3.11).

  Structure :
    1. GameHeader fixe en haut
    2. Contenu principal (scoreboard, plateau, etc.) — scrolle si trop long
    3. Footer sticky en bas du viewport (banniere actif + actions)

  Le footer utilise `position: sticky; bottom: 0`. Il reste collé au bas
  du viewport tant qu'il y a du contenu à scroller au-dessus ; sinon il
  est simplement à la fin de la page (comportement naturel).

  Usage : passer le contenu principal en enfant, et les actions à fixer
  en bas dans un snippet `footer` ({#snippet footer()}…{/snippet}).

  Le snippet `footer` est optionnel : sans lui, le layout se comporte
  comme un simple wrapper avec GameHeader.

  Le bouton 🏆 (infos match) apparaît automatiquement dans l'en-tête
  lorsqu'un match est actif, sans nécessiter de props supplémentaires
  dans les pages de jeu.

  Le joueur dont c'est le tour (élément du contenu marqué `aria-current`)
  est ramené à l'écran s'il est caché, au-dessus du footer : utile quand
  la liste des joueurs est plus haute que l'écran.

  `tipsId` : à chaque lancement de la partie, ses astuces « Bon à savoir »
  s'ouvrent, sauf si on a coché « Ne plus afficher ». Pas après « Rejouer »,
  la partie suivante d'un match ou une reprise (voir skipNextTips).

  Tant que le plateau est affiché, l'écran reste allumé, et chaque bouton
  touché vibre brièvement (selon les Réglages, voir #lib/native.js).
-->
<script>
  import GameHeader from './GameHeader.svelte';
  import MatchInfoOverlay from './MatchInfoOverlay.svelte';
  import { matchStore } from '#lib/stores/match.js';
  import { deviceSettings } from '#lib/stores/deviceSettings.js';
  import { keepScreenOn, vibrate } from '#lib/native.js';
  import { onBack, BACK_LEVEL } from '#lib/back.js';
  import { onMount } from 'svelte';
  import GameTips, { hasTips } from './GameTips.svelte';
  import { shouldShowTips } from '#lib/stores/tips.js';

  /**
   * @typedef {Object} Props
   * @property {any} title
   * @property {any} [icon]
   * @property {boolean} [canUndo]
   * @property {import('svelte').Snippet} [children]
   * @property {import('svelte').Snippet} [footer]
   * @property {() => void} [onhome]
   * @property {() => void} [onundo]
   * @property {() => void} [onrules]
   * @property {string} [tipsId]  jeu dont on montre les astuces au lancement
   */

  /** @type {Props} */
  let {
    title,
    icon = null,
    canUndo = false,
    children,
    footer,
    onhome,
    onundo,
    onrules,
    tipsId = ''
  } = $props();

  let tipsOpen = $state(false);
  onMount(() => {
    if (tipsId && hasTips(tipsId) && shouldShowTips(tipsId)) tipsOpen = true;
  });

  let matchInfoOpen = $state(false);

  // Écran allumé pendant la partie (relu si le réglage change).
  $effect(() => {
    void $deviceSettings.keepAwake;
    keepScreenOn(true);
    return () => keepScreenOn(false);
  });

  // Bouton retour d'Android pendant la partie : comme le bouton Accueil.
  $effect(() => {
    if (onhome) return onBack(() => onhome(), BACK_LEVEL.page);
  });

  /** @type {HTMLDivElement|undefined} */
  let layoutEl = $state();
  /** @type {HTMLDivElement|undefined} */
  let bodyEl = $state();
  /** @type {HTMLDivElement|undefined} */
  let footerEl = $state();

  // Le joueur actif change : on le fait apparaître s'il est caché.
  $effect(() => {
    if (!bodyEl) return;
    /** @type {Element|null} */
    let last = null;
    const follow = () => {
      const el = bodyEl?.querySelector('[aria-current="true"]') ?? null;
      if (!el || el === last) return;
      last = el;
      const top = el.getBoundingClientRect().top;
      const bottom = el.getBoundingClientRect().bottom;
      const limit = (footerEl?.getBoundingClientRect().top ?? window.innerHeight) - 8;
      if (top >= 8 && bottom <= limit) return;
      const footerH = window.innerHeight - limit;
      /** @type {HTMLElement} */ (el).style.scrollMarginBottom = `${Math.max(footerH, 8)}px`;
      /** @type {HTMLElement} */ (el).style.scrollMarginTop = '8px';
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    follow();
    const obs = new MutationObserver(follow);
    obs.observe(bodyEl, { subtree: true, childList: true, attributeFilter: ['aria-current'] });
    return () => obs.disconnect();
  });

  // Vibration à chaque bouton actif touché, pour tous les jeux d'un coup.
  $effect(() => {
    if (!layoutEl) return;
    /** @param {MouseEvent} e */
    const onClick = (e) => {
      const target = /** @type {Element} */ (e.target);
      if (target.closest?.('button:not(:disabled)')) vibrate();
    };
    layoutEl.addEventListener('click', onClick);
    return () => layoutEl?.removeEventListener('click', onClick);
  });
</script>

<div class="game-layout" bind:this={layoutEl}>
  <GameHeader
    {title}
    {icon}
    {canUndo}
    showMatchInfo={$matchStore.isActive}
    {onhome}
    {onundo}
    {onrules}
    onmatchinfo={() => (matchInfoOpen = true)}
  />

  <div class="game-layout-body" bind:this={bodyEl}>
    {@render children?.()}
  </div>

  {#if footer}
    <div class="game-layout-footer" bind:this={footerEl}>
      {@render footer?.()}
    </div>
  {/if}
</div>

{#if tipsId}
  <GameTips gameId={tipsId} open={tipsOpen} onclose={() => (tipsOpen = false)} />
{/if}

{#if $matchStore.isActive}
  <MatchInfoOverlay
    open={matchInfoOpen}
    currentGame={$matchStore.currentGame}
    totalGames={$matchStore.totalGames}
    matchScores={$matchStore.matchScores}
    results={$matchStore.results}
    onclose={() => (matchInfoOpen = false)}
  />
{/if}

<style>
  .game-layout {
    width: 100%;
  }

  .game-layout-footer {
    /* Reste collé au bas du viewport tant qu'on n'est pas tout en bas
       de la page. Quand le contenu tient sur l'écran, le footer est
       simplement à la fin (comportement naturel). */
    position: sticky;
    bottom: 0;
    z-index: 2;

    /* Fond opaque pour masquer le contenu qui passe en dessous au scroll.
       Reprend la couleur du body (var --color-pool) avec un fondu en haut
       pour adoucir la transition visuelle. */
    background: var(--color-pool);
    margin-top: 12px;
    padding: 12px 0 calc(8px + var(--inset-bottom));
  }
</style>
