<!--
  Composant RulesViewer : ouvre les règles d'un jeu dans un Overlay,
  en chargeant le fichier markdown correspondant et en le rendant via marked.

  Usage :
    <RulesViewer gameId="killer" open={showRules} onclose={() => (showRules = false)} />
-->
<script>
  import { marked } from 'marked';
  import { dynamicAsset } from '#lib/paths.js';
  import { locale } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import { tick } from 'svelte';
  import Overlay from './Overlay.svelte';
  import GameTips, { hasTips } from './GameTips.svelte';
  import { t } from 'svelte-i18n';
  import { noWidowsHtml } from '#lib/noWidows.js';
  import { GAMES } from '#lib/games.js';

  /**
   * @typedef {Object} Props
   * @property {any} [gameId]
   * @property {boolean} [open]
   * @property {() => void} [onclose]
   */

  /** @type {Props} */
  let { gameId = null, open = false, onclose } = $props();

  let html = $state('');
  let loading = $state(false);
  let error = $state(false);
  let tipsOpen = $state(false);

  // Ouvertures rapprochées (deux jeux de suite) : seule la dernière compte.
  let request = 0;
  async function loadRules(id) {
    const current = ++request;
    loading = true;
    error = false;
    html = '';
    try {
      const lang = get(locale) ?? 'fr';
      let r = await fetch(dynamicAsset(`rules/${lang}/${id}.md`));
      if (!r.ok && lang !== 'fr') {
        r = await fetch(dynamicAsset(`rules/fr/${id}.md`));
      }
      if (!r.ok) throw new Error(`${r.status}`);
      // Les images des règles s'écrivent {{base}}/assets/… dans le markdown.
      const md = (await r.text()).replace(/\{\{base\}\}\/([^\s)"']+)/g, (_, file) =>
        dynamicAsset(file)
      );
      // Le titre (# …) du fichier est remplacé par celui de l'appli : icône du
      // jeu et nom traduit, les mêmes que sur sa carte.
      const parsed = noWidowsHtml(await marked.parse(md)).replace(
        /^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/,
        ''
      );
      if (current === request) html = parsed;
    } catch {
      if (current === request) error = true;
    } finally {
      if (current === request) loading = false;
    }
  }
  $effect(() => {
    if (open && gameId) loadRules(gameId);
  });

  let gameIcon = $derived(GAMES.find((g) => g.id === gameId)?.icon ?? null);
  let gameTitle = $derived(
    gameId ? $t('games.rulesTitles.' + gameId, { default: $t('games.names.' + gameId) }) : ''
  );

  // Bouton « 💡 Astuces » à droite du titre : réduit à 💡 seulement si,
  // avec le mot, le titre passerait sur deux lignes.
  let content = $state();
  let tipsCompact = $state(false);

  /** Nombre de lignes d'un élément (lignes de texte de hauteur variable : emoji). */
  function lineCount(el) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const size = parseFloat(getComputedStyle(el).fontSize);
    const tops = [...range.getClientRects()].map((r) => r.top).sort((a, b) => a - b);
    return tops.filter((top, i) => i === 0 || top - tops[i - 1] > size / 2).length;
  }

  async function fitTips() {
    const title = content?.querySelector('h1');
    if (!title) return;
    tipsCompact = false;
    await tick();
    tipsCompact = lineCount(title) > 1;
  }

  $effect(() => {
    if (!content || !html) return;
    fitTips();
    // à chaque changement de largeur (rotation, fenêtre), pas de hauteur :
    // réduire le bouton change la hauteur du titre
    let width = content.clientWidth;
    const observer = new ResizeObserver(() => {
      if (content.clientWidth === width) return;
      width = content.clientWidth;
      fitTips();
    });
    observer.observe(content);
    return () => observer.disconnect();
  });
</script>

<Overlay {open} {onclose}>
  <div class="rules-content" bind:this={content}>
    {#if loading}
      <div class="rules-loading">⏳ {$t('rules.loading')}</div>
    {:else if error}
      <div class="rules-error">⚠️ {$t('rules.error')}</div>
    {:else}
      {#if gameId && hasTips(gameId)}
        <!-- flottant à droite : sur la ligne du titre (le # du markdown) -->
        <button
          class="rules-tips-link"
          class:compact={tipsCompact}
          aria-label={$t('tips.review')}
          title={$t('tips.review')}
          onclick={() => (tipsOpen = true)}
        >
          <span aria-hidden="true">💡</span><span class="tips-word">{$t('tips.reviewWord')}</span>
        </button>
      {/if}
      <h1 class="rules-title">
        {#if gameIcon}<img src={dynamicAsset(gameIcon)} alt="" class="rules-title-icon" />{/if}
        {gameTitle}
      </h1>
      <!-- @html : injecte le HTML rendu par marked. Le contenu vient
           de fichiers .md qu'on contrôle, pas d'entrée utilisateur ↦ pas de risque XSS. -->
      {@html html}
    {/if}
  </div>
</Overlay>

{#if gameId && hasTips(gameId)}
  <GameTips {gameId} open={tipsOpen} onclose={() => (tipsOpen = false)} />
{/if}

<style>
  .rules-tips-link {
    float: right;
    margin: 2px 0 6px 10px;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid rgba(var(--color-gold-rgb), 0.35);
    background: rgba(var(--color-gold-rgb), 0.08);
    color: var(--color-gold-light);
    font-family: inherit;
    font-size: 13px;
    font-weight: bold;
    white-space: nowrap;
    cursor: pointer;
  }
  .tips-word {
    margin-left: 0.35em;
  }
  .rules-tips-link.compact {
    padding: 5px 9px;
  }
  .rules-tips-link.compact .tips-word {
    display: none;
  }

  .rules-loading,
  .rules-error {
    text-align: center;
    padding: 40px 12px;
    color: rgba(var(--color-text-rgb), 0.6);
  }
  .rules-error {
    color: #ff8a8a;
  }

  /* Styles markdown — :global() est nécessaire car le HTML est injecté
     dynamiquement (Svelte ne voit pas les balises rendues par marked). */
  .rules-content .rules-title-icon {
    display: inline;
    height: 1.5em;
    width: auto;
    max-width: none;
    margin: 0 0.25em 0 0;
    vertical-align: -0.4em;
  }
  .rules-content :global(h1) {
    text-align: left;
    font-size: 24px;
    letter-spacing: 1px;
    padding: 0;
    margin: 0 0 4px;
    color: var(--color-gold);
  }
  .rules-content :global(blockquote) {
    border-left: 3px solid var(--color-gold);
    padding: 4px 0 4px 12px;
    margin: 8px 0 16px;
    color: rgba(var(--color-text-rgb), 0.7);
    font-style: italic;
  }
  .rules-content :global(h2) {
    font-size: 17px;
    margin: 18px 0 8px;
    color: var(--color-gold-light);
    letter-spacing: 0.5px;
  }
  .rules-content :global(h3) {
    font-size: 15px;
    margin: 14px 0 6px;
    color: rgba(var(--color-text-rgb), 0.95);
  }
  .rules-content :global(p) {
    font-size: 14px;
    line-height: 1.5;
    margin: 6px 0;
    color: rgba(var(--color-text-rgb), 0.85);
  }
  .rules-content :global(ul),
  .rules-content :global(ol) {
    padding-left: 22px;
    margin: 6px 0;
  }
  .rules-content :global(li) {
    font-size: 14px;
    line-height: 1.5;
    margin: 4px 0;
    color: rgba(var(--color-text-rgb), 0.85);
  }
  .rules-content :global(img) {
    display: block;
    max-width: 80%;
    height: auto;
    margin: 8px auto;
    border-radius: 8px;
  }
  .rules-content :global(strong) {
    color: white;
  }
  .rules-content :global(em) {
    color: rgba(var(--color-text-rgb), 0.7);
  }
  .rules-content :global(code) {
    background: rgba(0, 0, 0, 0.35);
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 13px;
  }
  .rules-content :global(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0;
    font-size: 13px;
  }
  .rules-content :global(th),
  .rules-content :global(td) {
    padding: 6px 8px;
    border-bottom: 1px solid rgba(var(--color-text-rgb), 0.12);
    text-align: left;
    vertical-align: top;
  }
  .rules-content :global(th) {
    color: var(--color-gold);
    font-weight: bold;
    background: rgba(0, 0, 0, 0.2);
  }
  .rules-content :global(tr:last-child td) {
    border-bottom: none;
  }
</style>
