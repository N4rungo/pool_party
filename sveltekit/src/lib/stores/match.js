/**
 * Match store — gestion d'un "match" (série de N parties du même jeu).
 *
 * Un match regroupe N parties avec les mêmes joueurs.
 * Après chaque partie, 1 point de match est attribué au(x) vainqueur(s).
 * Après toutes les parties, un écran récap final affiche le vainqueur du match.
 */

import { derived } from 'svelte/store';
import { persisted, isObject } from './persisted.js';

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

const isScores = (v) => isObject(v) && Object.values(v).every((x) => typeof x === 'number');

const { store: _store } = persisted(STORAGE_KEY, {
  fallback: () => ({ ...DEFAULT_STATE }),
  validate: (v) =>
    isObject(v) &&
    typeof v.isActive === 'boolean' &&
    Array.isArray(v.players) &&
    v.players.every((n) => typeof n === 'string') &&
    Array.isArray(v.results) &&
    (v.matchScores === undefined || isScores(v.matchScores))
      ? { ...DEFAULT_STATE, ...v }
      : undefined
});

export const matchStore = _store;

/**
 * Ajoute `delta` (sans descendre sous 0) au score de chaque nom, s'il fait
 * partie du match. Les noms viennent de l'utilisateur : on ne touche qu'aux
 * propriétés propres, jamais à celles héritées (« constructor », « __proto__ »).
 * @param {Record<string, number>} scores
 * @param {string[]} names
 * @param {number} delta
 */
function addToScores(scores, names, delta) {
  return Object.fromEntries(
    Object.entries(scores).map(([name, score]) => [
      name,
      names.includes(name) ? Math.max(0, (score || 0) + delta) : score
    ])
  );
}

/**
 * Lance un nouveau match.
 * @param {string} gameId  - identifiant du jeu ('chicago', 'killer', etc.)
 * @param {string[]} players - tableau de noms de joueurs
 * @param {number} totalGames - nombre de parties dans le match
 */
export function startMatch(gameId, players, totalGames) {
  // Object.fromEntries crée de vraies propriétés, même pour « __proto__ »
  // (une affectation `scores[nom] = 0` changerait le prototype de l'objet).
  const matchScores = Object.fromEntries(players.map((name) => [name, 0]));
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
    const newMatchScores = addToScores(s.matchScores, winners, 1);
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
    const newMatchScores = addToScores(s.matchScores, last.winners, -1);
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
