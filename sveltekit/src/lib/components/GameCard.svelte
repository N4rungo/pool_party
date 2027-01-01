<!--
  Composant GameCard : carte de jeu sur le launcher.

  Usage :
    <GameCard {game} isFavorite={bool} onrules={openRules} onfavorite={toggle} />

  - prop `game`       : objet { id, name, icon, ... } provenant de games.js
  - prop `isFavorite` : si le jeu est dans les favoris
  - événement `rules`    : émis avec l'id du jeu quand on clique sur 📖
  - événement `favorite` : émis avec l'id du jeu quand on clique sur ☆/★
  - La zone gauche (icône + nom) est un lien cliquable vers le jeu
  - Le bouton ▶ a été supprimé
-->
<script>
  import { resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
  import { t } from 'svelte-i18n';

  /**
   * @typedef {Object} Props
   * @property {any} game
   * @property {boolean} [isFavorite]
   * @property {(gameId: string) => void} [onrules]
   * @property {(gameId: string) => void} [onfavorite]
   */

  /** @type {Props} */
  let { game, isFavorite = false, onrules, onfavorite } = $props();

  let pressing = $state(false);

  function openRules() {
    onrules?.(game.id);
  }

  function toggleFavorite() {
    onfavorite?.(game.id);
  }
</script>

<div class="game-card" class:pressing>
  <!-- Étoile favoris : coin haut-droit -->
  <button
    class="star-btn"
    class:is-favorite={isFavorite}
    onclick={toggleFavorite}
    aria-label={isFavorite ? $t('games.card.removeFavorite') : $t('games.card.addFavorite')}
  >
    {isFavorite ? '★' : '☆'}
  </button>

  <!-- Zone cliquable gauche → lance le jeu -->
  <a
    class="card-play-area"
    href={resolve(/** @type {import('$app/types').Path} */ (game.id))}
    aria-label={$t('games.card.play', { values: { name: $t('games.names.' + game.id) } })}
    ontouchstart={() => (pressing = true)}
    ontouchend={() => (pressing = false)}
    ontouchcancel={() => (pressing = false)}
  >
    <div class="game-icon">
      <img src={dynamicAsset(game.icon)} alt="" />
    </div>
    <div class="game-info">
      <div class="game-name">{$t('games.names.' + game.id)}</div>
      <div class="game-tagline">{$t('games.taglines.' + game.id)}</div>
    </div>
  </a>

  <!-- Bouton règles -->
  <div class="game-card-actions">
    <button class="btn-card-rules" onclick={openRules} aria-label={$t('games.card.rules')}>
      📖
    </button>
  </div>
</div>

<style>
  .game-card {
    position: relative;
    background: linear-gradient(145deg, rgba(var(--color-text-rgb), 0.07), rgba(0, 0, 0, 0.2));
    border: 1px solid rgba(var(--color-gold-rgb), 0.3);
    border-radius: 20px;
    /* padding-right : étoile (34px) à right:5px → zone 39px, bouton règles laisse 6px de séparation */
    padding: 16px 42px 16px 18px;
    display: flex;
    align-items: center;
    gap: 0;
    transition:
      border-color 0.1s,
      box-shadow 0.1s;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
  }

  /* Effet gold immédiat au touch (géré en JS pour éviter le délai :active mobile) */
  .game-card.pressing {
    border-color: rgba(var(--color-gold-rgb), 0.8);
    box-shadow:
      0 0 0 1px rgba(var(--color-gold-rgb), 0.25),
      0 4px 20px rgba(0, 0, 0, 0.4);
  }

  /* ── Zone cliquable gauche ── */
  .card-play-area {
    display: flex;
    align-items: center;
    gap: 18px;
    flex: 1;
    min-width: 0;
    text-decoration: none;
    padding: 4px 12px 4px 0;
    border-radius: 14px;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }

  /* ── Icône ── */
  .game-icon {
    width: clamp(44px, 13vw, 56px);
    height: clamp(44px, 13vw, 56px);
    display: flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.4));
    flex-shrink: 0;
  }

  .game-icon img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  /* ── Infos ── */
  .game-info {
    flex: 1;
    min-width: 0;
  }

  .game-name {
    font-size: clamp(14px, 4.8vw, 20px);
    font-weight: bold;
    color: var(--color-gold);
    text-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.3);
    margin-bottom: 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .game-tagline {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.5);
    font-style: italic;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* ── Bouton règles ── */
  .game-card-actions {
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }

  .btn-card-rules {
    height: 44px;
    min-width: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    font-family: inherit;
    font-size: 16px;
    cursor: pointer;
    transition:
      transform 0.1s,
      box-shadow 0.1s;
    -webkit-tap-highlight-color: transparent;
    background: rgba(var(--color-text-rgb), 0.08);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    color: rgba(var(--color-text-rgb), 0.85);
    box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
    padding: 0 12px;
  }
  .btn-card-rules:hover {
    background: rgba(var(--color-text-rgb), 0.14);
  }
  .btn-card-rules:active {
    transform: translateY(3px);
    box-shadow: none;
  }

  /* ── Étoile favoris ── */
  .star-btn {
    position: absolute;
    top: 5px;
    right: 5px;
    width: 34px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    font-size: 25px;
    color: rgba(var(--color-text-rgb), 0.2);
    cursor: pointer;
    padding: 0;
    line-height: 1;
    transition:
      color 0.15s,
      transform 0.1s;
    -webkit-tap-highlight-color: transparent;
  }
  .star-btn:hover {
    color: rgba(var(--color-gold-rgb), 0.7);
    transform: scale(1.15);
  }
  .star-btn.is-favorite {
    color: var(--color-gold);
  }
  .star-btn.is-favorite:hover {
    color: rgba(var(--color-gold-rgb), 0.7);
  }
  .star-btn:active {
    transform: scale(0.9);
  }

  /* ── Tablette / Desktop ── */
  @media (min-width: 700px) {
    .game-card {
      padding: 18px 52px 18px 22px;
    }
    .game-icon img {
      width: clamp(50px, 5vw, 64px);
      height: clamp(50px, 5vw, 64px);
    }
    .game-name {
      font-size: clamp(16px, 1.8vw, 22px);
    }
    .btn-card-rules {
      height: 48px;
      min-width: 48px;
      font-size: 17px;
    }
    .star-btn {
      top: 7px;
      right: 7px;
      font-size: 24px;
      width: 36px;
      height: 36px;
    }
  }
</style>
