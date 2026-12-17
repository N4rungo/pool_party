/**
 * Jeux comptés par séries (« breaks ») jusqu'à un score cible par joueur :
 * 14-1 continu et carambole. Même page (BreakGame.svelte), seules changent
 * ces options.
 *
 * @typedef {object} BreakGameConfig
 * @property {string} id         id du jeu (route, historique, clés i18n `<id>.*`, règles)
 * @property {string} name       titre de l'écran de réglages
 * @property {string} gameTitle  titre pendant la partie
 * @property {string} icon       image dans static/assets/
 * @property {object} logic      module de logique du jeu ($lib/games/<id>.js)
 * @property {{ minPlayers: number, maxPlayers: number, defaultTarget: number,
 *   minTarget: number, maxTarget: number, targetStep: number }} limits
 * @property {boolean} fault     bouton « Faute » (pénalité, 14-1)
 * @property {string} nextKey    clé i18n du bouton « Suivant »
 */
import * as straightpool from '$lib/games/straightpool.js';
import * as carom from '$lib/games/carom.js';

/** @type {Record<string, BreakGameConfig>} */
export const BREAK_GAMES = {
  straightpool: {
    id: 'straightpool',
    name: '14-1 Continu',
    gameTitle: '14-1 CONTINU',
    icon: 'triangle_14-1.png',
    logic: straightpool,
    limits: {
      minPlayers: straightpool.STRAIGHTPOOL_MIN_PLAYERS,
      maxPlayers: straightpool.STRAIGHTPOOL_MAX_PLAYERS,
      defaultTarget: straightpool.STRAIGHTPOOL_DEFAULT_TARGET,
      minTarget: straightpool.STRAIGHTPOOL_MIN_TARGET,
      maxTarget: straightpool.STRAIGHTPOOL_MAX_TARGET,
      targetStep: straightpool.STRAIGHTPOOL_TARGET_STEP
    },
    fault: true,
    nextKey: 'setup.next'
  },
  carom: {
    id: 'carom',
    name: 'Carambole',
    gameTitle: 'CARAMBOLE',
    icon: '3_billes.png',
    logic: carom,
    limits: {
      minPlayers: carom.CAROM_MIN_PLAYERS,
      maxPlayers: carom.CAROM_MAX_PLAYERS,
      defaultTarget: carom.CAROM_DEFAULT_TARGET,
      minTarget: carom.CAROM_MIN_TARGET,
      maxTarget: carom.CAROM_MAX_TARGET,
      targetStep: carom.CAROM_TARGET_STEP
    },
    fault: false,
    nextKey: 'carom.nextBtn'
  }
};
