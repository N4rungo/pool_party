import { undoable } from './undo.js';
import { arrival, isActive, nextActive } from './places.js';
/**
 * Logique métier du jeu Chicago — extraite du composant Svelte pour rester
 * testable et lisible. Que des fonctions pures (sauf le random initial) ;
 * la réactivité est gérée côté .svelte.
 */

/** Total des points sur la table : 1 + 2 + … + 15. */
export const CHICAGO_TOTAL_POINTS = 120;
export const CHICAGO_MIN_PLAYERS = 2;
export const CHICAGO_MAX_PLAYERS = 4;

/**
 * Score à atteindre : un de plus que la part de chacun, (120 / N) + 1.
 * 61 à 2 joueurs, 41 à 3, 31 à 4.
 */
export const chicagoTarget = (count) => Math.floor(CHICAGO_TOTAL_POINTS / count) + 1;

/** Objectif de la partie (une sauvegarde d'avant la 1.6.36 n'en a pas : 2 joueurs). */
export const targetOf = (state) => state.target ?? chicagoTarget(2);

// Triangle : numéros des billes par rangée (1 en haut, 11-15 en bas)
export const CHICAGO_TRIANGLE = [[1], [2, 3], [4, 5, 6], [7, 8, 9, 10], [11, 12, 13, 14, 15]];

/**
 * Bille empochée sur une faute (choix de la configuration) :
 *  - 'respot' : remise en jeu sur la mouche ; rien à saisir, on passe la main ;
 *  - 'lost'   : perdue, sans points ; le bouton Faute la retire du plateau.
 */
export const CHICAGO_FOUL_RULES = ['respot', 'lost'];

/**
 * Crée l'état initial de la partie, les joueurs dans l'ordre de jeu.
 * starterIndex impose qui commence ; sinon le premier de la liste.
 *
 * @param {string[]} names
 * @param {{ starterIndex?: number, foulRule?: string }} [options]
 */
export function createInitialState(names, { starterIndex = 0, foulRule = 'respot' } = {}) {
  return {
    players: names.map((name, i) => ({
      name: name || `Joueur ${i + 1}`,
      score: 0,
      bestBreak: 0
    })),
    currentIndex: starterIndex,
    target: chicagoTarget(names.length),
    // points marqués depuis que le joueur actif a la main
    currentBreak: 0,
    foulRule,
    pocketedBalls: new Set(),
    lostBalls: new Set(),
    history: []
  };
}

/** Break en cours et meilleur break (une sauvegarde d'avant la 1.6.30 n'en a pas). */
export const currentBreakOf = (state) => state.currentBreak ?? 0;
export const bestBreakOf = (player) => player.bestBreak ?? 0;

/** Billes perdues sur faute (une ancienne sauvegarde n'en a pas). */
const lostOf = (state) => state.lostBalls ?? new Set();

/** La bille n'est plus sur la table : empochée ou perdue. */
export function isOut(state, ballNumber) {
  return state.pocketedBalls.has(ballNumber) || lostOf(state).has(ballNumber);
}

const { record, undo } = undoable([], {
  // JSON ne sait pas écrire les Set : les billes sont copiées en tableaux
  encode: (state) => ({
    players: state.players,
    currentIndex: state.currentIndex,
    currentBreak: currentBreakOf(state),
    pocketedBalls: [...state.pocketedBalls],
    lostBalls: [...lostOf(state)]
  }),
  decode: (snap) => ({
    players: snap.players,
    currentIndex: snap.currentIndex,
    currentBreak: snap.currentBreak ?? 0,
    pocketedBalls: new Set(snap.pocketedBalls),
    lostBalls: new Set(snap.lostBalls ?? [])
  })
});
export { undo };

/** Points encore sur la table (billes ni empochées ni perdues). */
export function remainingPoints(state) {
  let sum = 0;
  for (let n = 1; n <= 15; n++) if (!isOut(state, n)) sum += n;
  return sum;
}

/**
 * Classement figé des joueurs encore en jeu, ou null si la partie doit
 * continuer. Il est figé quand plus personne ne peut atteindre l'objectif
 * et que les points restants ne peuvent plus changer l'ordre (chaque écart
 * dépasse ce qui reste sur la table, ou la table est vide).
 * Renvoie les joueurs du meilleur au moins bon.
 */
export function settledRanking(state) {
  const active = state.players.filter(isActive);
  const rest = remainingPoints(state);
  if (active.some((p) => p.score + rest >= targetOf(state))) return null;
  const sorted = [...active].sort((a, b) => b.score - a.score);
  if (rest === 0) return sorted;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i - 1].score - sorted[i].score <= rest) return null;
  }
  return sorted;
}

/**
 * Noms qu'on peut classer dans un classement figé : du premier jusqu'à la
 * première égalité (deux joueurs à égalité ne se départagent pas).
 */
export function clearPlaces(sorted) {
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    const tiedPrev = i > 0 && sorted[i - 1].score === sorted[i].score;
    const tiedNext = i < sorted.length - 1 && sorted[i + 1].score === sorted[i].score;
    if (tiedPrev || tiedNext) break;
    out.push(sorted[i].name);
  }
  return out;
}

/** Après un coup : objectif atteint, classement figé, ou on continue. */
function outcomeOf(newState) {
  const player = newState.players[newState.currentIndex];
  if (isActive(player) && player.score >= targetOf(newState)) {
    return { kind: 'win', winner: player };
  }
  const ranking = settledRanking(newState);
  if (ranking) return { kind: 'settled', ranking };
  return { kind: 'continue' };
}

/**
 * Arrivée du joueur actif (objectif atteint), comme `arrival` de places.js,
 * mais la place suivante ne se joue que si le classement n'est pas déjà
 * figé : sinon, les joueurs restants sont classés au score.
 */
export function chicagoArrival(state) {
  const a = arrival(state);
  if (!a.continuePlace) return a;
  const ranking = settledRanking(a.preview);
  if (!ranking) return a;
  return { ...a, places: [...a.places, ...clearPlaces(ranking)], continuePlace: 0 };
}

/**
 * Empoche une bille pour le joueur actif.
 * Retourne { newState, outcome } où outcome est :
 *   - { kind: 'continue' }
 *   - { kind: 'win', winner: player }
 *   - { kind: 'draw', score: number }
 *   - { kind: 'noop' } si la bille était déjà empochée
 */
export function pocketBall(state, ballNumber) {
  if (isOut(state, ballNumber)) {
    return { newState: state, outcome: { kind: 'noop' } };
  }

  const newState = {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    pocketedBalls: new Set(state.pocketedBalls),
    lostBalls: new Set(lostOf(state)),
    history: record(state)
  };
  newState.pocketedBalls.add(ballNumber);
  const player = newState.players[newState.currentIndex];
  player.score += ballNumber;
  // le break compte dès la bille empochée : un break gagnant est enregistré
  newState.currentBreak = currentBreakOf(state) + ballNumber;
  player.bestBreak = Math.max(bestBreakOf(player), newState.currentBreak);

  return { newState, outcome: outcomeOf(newState) };
}

/**
 * Faute, variante « perdue » : les billes tombées pendant la faute sortent
 * de la table sans rapporter de points, et la main passe. `balls` peut être
 * vide (faute sans bille empochée). La partie s'arrête si le classement
 * est figé (voir settledRanking).
 */
export function foulLost(state, balls) {
  const lostBalls = new Set(lostOf(state));
  for (const n of balls) if (!isOut(state, n)) lostBalls.add(n);
  const newState = {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    pocketedBalls: new Set(state.pocketedBalls),
    lostBalls,
    currentIndex: nextActive(state.players, state.currentIndex),
    currentBreak: 0,
    history: record(state)
  };
  const ranking = settledRanking(newState);
  return { newState, outcome: ranking ? { kind: 'settled', ranking } : { kind: 'continue' } };
}

/**
 * Passe la main au joueur suivant encore en jeu.
 */
export function endTurn(state) {
  return {
    ...state,
    history: record(state),
    currentIndex: nextActive(state.players, state.currentIndex),
    currentBreak: 0
  };
}
