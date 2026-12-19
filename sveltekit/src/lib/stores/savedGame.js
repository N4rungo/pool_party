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

import { writable, get } from 'svelte/store';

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
function loadFromStorage() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw, reviver);
    if (!parsed || parsed.v !== VERSION || typeof parsed.gameId !== 'string' || !parsed.data) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveToStorage(saved) {
  if (typeof window === 'undefined') return;
  try {
    if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved, replacer));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* stockage indisponible (navigation privée, quota) : on ignore */
  }
}

const _store = writable(loadFromStorage());
_store.subscribe(saveToStorage);

/** Lecture seule pour l'affichage (bandeau « Partie en cours » de l'accueil). */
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
