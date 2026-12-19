<!--
  Politique de confidentialité. Son adresse publique
  (https://n4rungo.github.io/pool_party/privacy) est déclarée sur la fiche du
  Play Store : elle doit rester valide tant que l'appli y est publiée.
  Textes : clés `privacy.*` de #lib/i18n (même structure en FR et en EN).
-->
<script>
  import { resolve } from '$app/paths';
  import { t, json, locale } from 'svelte-i18n';
  import { setLang } from '#lib/i18n/index.js';

  /** Date de la dernière modification du texte : à changer avec lui. */
  const UPDATED = new Date(2026, 11, 19);

  /** @type {{ title: string, paragraphs: string[], items: string[] }[]} */
  const sections = $derived(/** @type {any} */ ($json('privacy.sections')) ?? []);
  const updated = $derived(
    UPDATED.toLocaleDateString($locale ?? 'fr', { day: 'numeric', month: 'long', year: 'numeric' })
  );
</script>

<svelte:head>
  <title>{$t('privacy.title')} · Pool Party</title>
</svelte:head>

<article class="page privacy">
  <div class="top">
    <a class="back" href={resolve('/(shell)/settings')}>{$t('privacy.back')}</a>
    <div class="langs">
      {#each ['fr', 'en'] as lang}
        <button class:active={$locale === lang} onclick={() => setLang(lang)}>
          {lang.toUpperCase()}
        </button>
      {/each}
    </div>
  </div>
  <h1>{$t('privacy.title')}</h1>
  <p class="updated">{$t('privacy.updated', { values: { date: updated } })}</p>
  <p>{$t('privacy.intro')}</p>
  <p class="summary">{$t('privacy.summary')}</p>

  {#each sections as section}
    <h2>{section.title}</h2>
    {#each section.paragraphs as paragraph}
      <p>{paragraph}</p>
    {/each}
    {#if section.items.length}
      <ul>
        {#each section.items as item}
          <li>{item}</li>
        {/each}
      </ul>
    {/if}
  {/each}
</article>

<style>
  .privacy {
    width: var(--content-w);
    max-width: 720px;
    margin: 0 auto;
    padding: 16px 0 32px;
    line-height: 1.55;
    color: rgba(var(--color-text-rgb), 0.85);
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .langs {
    display: flex;
    gap: 4px;
  }

  .langs button {
    border: 1px solid rgba(var(--color-text-rgb), 0.2);
    background: transparent;
    color: rgba(var(--color-text-rgb), 0.6);
    border-radius: 8px;
    padding: 4px 10px;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .langs button.active {
    border-color: var(--color-gold);
    color: var(--color-gold);
  }

  .back {
    color: rgba(var(--color-text-rgb), 0.6);
    text-decoration: none;
    font-size: 14px;
  }

  h1 {
    font-size: 22px;
    color: var(--color-gold);
    text-align: left;
    letter-spacing: normal;
    text-shadow: none;
    padding: 0;
    margin: 12px 0 4px;
  }

  h2 {
    font-size: 16px;
    color: var(--color-gold);
    margin: 22px 0 6px;
  }

  p,
  ul {
    margin: 0 0 10px;
  }

  ul {
    padding-left: 20px;
  }

  .updated {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  .summary {
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid rgba(var(--color-gold-rgb), 0.4);
    background: rgba(var(--color-gold-rgb), 0.08);
    font-weight: bold;
  }
</style>
