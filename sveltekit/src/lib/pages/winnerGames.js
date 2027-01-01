/**
 * Jeux où l'on déclare simplement le vainqueur de chaque partie : même page
 * (WinnerGame.svelte), seules changent ces options.
 *
 * @typedef {object} WinnerGameConfig
 * @property {string} id          id du jeu (route, historique, clés i18n `<id>.*`, règles)
 * @property {string} icon        image dans static/assets/
 * @property {number} maxPlayers
 * @property {boolean} solo       mode « chacun pour soi » possible (sinon toujours en équipes)
 * @property {string} teamKeys    préfixe des clés i18n du mode équipe (`pool.teamA`…)
 * @property {{ key: string, highlight?: boolean }[]} reminders
 *   rappels de règles affichés pendant la partie, clés `<id>.<key>` ;
 *   `highlight` met le rappel en avant
 */
import { PLAYER_LIMIT } from '#lib/games.js';

/** @type {Record<string, WinnerGameConfig>} */
export const WINNER_GAMES = {
  nineball: {
    id: 'nineball',
    icon: 'bille_9.png',
    maxPlayers: PLAYER_LIMIT,
    solo: true,
    teamKeys: 'pool',
    reminders: [{ key: 'reminderLowest' }, { key: 'reminderNine' }, { key: 'reminderFault' }]
  },
  tenball: {
    id: 'tenball',
    icon: 'bille_10.png',
    maxPlayers: PLAYER_LIMIT,
    solo: true,
    teamKeys: 'pool',
    reminders: [
      { key: 'reminderLowest' },
      { key: 'reminderCall', highlight: true },
      { key: 'reminderTen' },
      { key: 'reminderFault' }
    ]
  },
  pool: {
    id: 'pool',
    icon: 'bille_8.png',
    maxPlayers: PLAYER_LIMIT,
    solo: false,
    teamKeys: 'pool',
    reminders: [{ key: 'reminderFault' }, { key: 'reminderBlack' }]
  },
  blackball: {
    id: 'blackball',
    icon: '3_billes_blackball.png',
    maxPlayers: PLAYER_LIMIT,
    solo: false,
    teamKeys: 'blackball',
    reminders: [{ key: 'reminderFault' }, { key: 'reminderBlack' }]
  }
};
