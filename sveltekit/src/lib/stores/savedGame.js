/**
 * Partie en cours sauvegardée — pour la reprendre après une fermeture de
 * l'app, un rechargement ou un redémarrage du téléphone.
 *
 * Un seul emplacement : la dernière partie jouée. Lancer une autre partie
 * remplace la sauvegarde (comme le match, qui n'existe qu'en un exemplaire).
 *
 * Clé localStorage : 'pool_party_saved_game'
 * Structure : { v, gameId, savedAt, matchGame, players, data }
 *   - matchGame : numéro de la partie dans le match en cours (null hors match),
 *                 pour ne pas reprendre une partie qui ne correspond plus au match ;
 *   - players   : noms affichés sur l'accueil (« Alice, Bob ») ;
 *   - data      : ce que la page du jeu a besoin de retrouver (voir `persist`
 *                 dans #lib/session/gameSession.svelte.js).
 */

import { get } from 'svelte/store';
import { persisted, isObject } from './persisted.js';

const STORAGE_KEY = 'pool_party_saved_game';
/** À incrémenter si le format de `data` change de façon incompatible. */
const VERSION = 1;

// JSON ne sait pas écrire les Set (billes empochées du Chicago, par exemple).
const replacer = (_key, value) => (value instanceof Set ? { __set: [...value] } : value);
const reviver = (_key, value) =>
  value && typeof value === 'object' && Array.isArray(value.__set) ? new Set(value.__set) : value;

/**
 * @typedef {{ v: number, gameId: string, savedAt: number, matchGame: number|null, players: string[], data: any }} SavedGame
 */

/** @returns {SavedGame|null} */

const { store: _store } = persisted(STORAGE_KEY, {
  fallback: () => null,
  // Une sauvegarde d'un autre format (autre version) est ignorée : la
  // partie repart des réglages, rien ne plante.
  validate: (v) =>
    isObject(v) &&
    v.v === VERSION &&
    typeof v.gameId === 'string' &&
    isObject(v.data) &&
    (v.players === undefined || Array.isArray(v.players))
      ? v
      : undefined,
  replacer,
  reviver,
  isEmpty: (v) => v === null
});

export const savedGameStore = { subscribe: _store.subscribe };

/**
 * @param {string} gameId
 * @param {any} data
 * @param {{ matchGame?: number|null, players?: string[] }} [meta]
 */
export function saveGame(gameId, data, { matchGame = null, players = [] } = {}) {
  // Copie détachée : ni proxy Svelte ni référence vers l'état vivant de la page.
  const copy = JSON.parse(JSON.stringify(data, replacer), reviver);
  _store.set({
    v: VERSION,
    gameId,
    savedAt: Date.now(),
    matchGame,
    players: [...players],
    data: copy
  });
}

/** Sauvegarde de ce jeu, ou null. */
export function getSavedGame(gameId) {
  const saved = get(_store);
  return saved && saved.gameId === gameId ? saved : null;
}

export function clearSavedGame() {
  _store.set(null);
}
