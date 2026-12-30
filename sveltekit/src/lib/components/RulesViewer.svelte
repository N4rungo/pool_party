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
  import Overlay from './Overlay.svelte';
  import GameTips, { hasTips } from './GameTips.svelte';
  import { t } from 'svelte-i18n';
  import { noWidowsHtml } from '#lib/noWidows.js';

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
      const parsed = noWidowsHtml(await marked.parse(md));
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
</script>

<Overlay {open} {onclose}>
  <div class="rules-content">
    {#if loading}
      <div class="rules-loading">⏳ {$t('rules.loading')}</div>
    {:else if error}
      <div class="rules-error">⚠️ {$t('rules.error')}</div>
    {:else}
      {#if gameId && hasTips(gameId)}
        <!-- flottant à droite : sur la ligne du titre (le # du markdown) -->
        <button class="rules-tips-link" onclick={() => (tipsOpen = true)}>
          {$t('tips.review')}
        </button>
      {/if}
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
