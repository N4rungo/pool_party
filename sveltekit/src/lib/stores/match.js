/**
 * Match store — gestion d'un "match" (série de N parties du même jeu).
 *
 * Un match regroupe N parties avec les mêmes joueurs.
 * Après chaque partie, 1 point de match est attribué au(x) vainqueur(s).
 * Après toutes les parties, un écran récap final affiche le vainqueur du match.
 */

import { writable, derived } from 'svelte/store';

const STORAGE_KEY = 'pool_party_match';

const DEFAULT_STATE = {
  isActive: false,
  gameId: null,
  totalGames: 3,
  currentGame: 1,
  players: [],
  results: [],
  matchScores: {}
};

function loadFromStorage() {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    // Validation minimale
    if (
      typeof parsed !== 'object' ||
      typeof parsed.isActive !== 'boolean' ||
      !Array.isArray(parsed.players) ||
      !Array.isArray(parsed.results)
    ) {
      return DEFAULT_STATE;
    }
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveToStorage(state) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors (private browsing, full storage, etc.)
  }
}

// Initialisation depuis localStorage
const initialState = loadFromStorage();

const _store = writable(initialState);

// Persist every update
_store.subscribe(saveToStorage);

export const matchStore = _store;

/**
 * Lance un nouveau match.
 * @param {string} gameId  - identifiant du jeu ('chicago', 'killer', etc.)
 * @param {string[]} players - tableau de noms de joueurs
 * @param {number} totalGames - nombre de parties dans le match
 */
export function startMatch(gameId, players, totalGames) {
  const matchScores = {};
  for (const name of players) {
    matchScores[name] = 0;
  }
  _store.set({
    isActive: true,
    gameId,
    totalGames,
    currentGame: 1,
    players,
    results: [],
    matchScores
  });
}

/**
 * Enregistre le résultat d'une partie.
 * @param {string[]} winners  - noms du/des vainqueur(s)
 * @param {{ name: string, score: number }[]} allScores - scores de tous les joueurs
 * @param {Record<string, number> | null} [breaks] - meilleur break de chacun
 *   dans cette partie (jeux à break seulement : Snooker, 14-1, Carambole)
 */
export function recordResult(winners, allScores, breaks = null) {
  _store.update((s) => {
    const newMatchScores = { ...s.matchScores };
    for (const name of winners) {
      if (name in newMatchScores) {
        newMatchScores[name] = (newMatchScores[name] || 0) + 1;
      }
    }
    const newResults = [
      ...s.results,
      {
        gameNumber: s.currentGame,
        winners: [...winners],
        allScores,
        ...(breaks ? { breaks } : {})
      }
    ];
    return {
      ...s,
      matchScores: newMatchScores,
      results: newResults,
      currentGame: s.currentGame + 1
    };
  });
}

/**
 * Partie continuée pour les places suivantes : les breaks joués après le
 * premier gagnant comptent aussi. Remplace les breaks du dernier résultat.
 * @param {Record<string, number> | null} breaks
 * @returns {Record<string, number> | null} les breaks d'avant (pour l'undo)
 */
export function setLastBreaks(breaks) {
  let previous = null;
  _store.update((s) => {
    if (s.results.length === 0) return s;
    const last = s.results[s.results.length - 1];
    previous = last.breaks ?? null;
    const { breaks: _old, ...rest } = last;
    const updated = breaks ? { ...rest, breaks } : rest;
    return { ...s, results: [...s.results.slice(0, -1), updated] };
  });
  return previous;
}

/**
 * Annule le dernier résultat enregistré (pour l'undo du coup décisif).
 */
export function undoResult() {
  _store.update((s) => {
    if (s.results.length === 0) return s;
    const last = s.results[s.results.length - 1];
    const newMatchScores = { ...s.matchScores };
    for (const name of last.winners) {
      if (name in newMatchScores) {
        newMatchScores[name] = Math.max(0, (newMatchScores[name] || 0) - 1);
      }
    }
    return {
      ...s,
      matchScores: newMatchScores,
      results: s.results.slice(0, -1),
      currentGame: s.currentGame - 1
    };
  });
}

/**
 * Termine le match et remet l'état par défaut.
 */
export function endMatch() {
  _store.set({ ...DEFAULT_STATE });
}

/**
 * Store dérivé : true quand la partie en cours est la dernière du match.
 * Note : on compare currentGame au totalGames AVANT l'incrément de recordResult.
 */
export const isLastGame = derived(_store, ($s) => $s.isActive && $s.currentGame === $s.totalGames);

/**
 * Victoires nécessaires pour remporter un match « meilleur sur N » :
 * la majorité absolue. BO3 = 2, BO5 = 3, BO7 = 4.
 * @param {number} totalGames
 */
export function winTarget(totalGames) {
  return Math.ceil(totalGames / 2);
}

/** Store dérivé : true dès qu'un joueur a atteint la cible de victoires (BO X). */
export const isMatchClinched = derived(_store, ($s) => {
  if (!$s.isActive) return false;
  const target = winTarget($s.totalGames);
  return Object.values($s.matchScores).some((pts) => pts >= target);
});
