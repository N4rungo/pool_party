import { undoable } from './undo.js';
/**
 * Logique métier du jeu Chicago — extraite du composant Svelte pour rester
 * testable et lisible. Que des fonctions pures (sauf le random initial) ;
 * la réactivité est gérée côté .svelte.
 */

export const CHICAGO_TARGET_SCORE = 61;

// Triangle : numéros des billes par rangée (1 en haut, 11-15 en bas)
export const CHICAGO_TRIANGLE = [[1], [2, 3], [4, 5, 6], [7, 8, 9, 10], [11, 12, 13, 14, 15]];

/**
 * Bille empochée sur une faute (choix de la configuration) :
 *  - 'respot' : remise en jeu sur la mouche ; rien à saisir, on passe la main ;
 *  - 'lost'   : perdue, sans points ; le bouton Faute la retire du plateau.
 */
export const CHICAGO_FOUL_RULES = ['respot', 'lost'];

/**
 * Crée l'état initial de la partie à partir des noms de joueurs.
 * starterIndex (0 ou 1) impose qui commence ; sinon tirage au sort.
 */
export function createInitialState(
  player0Name,
  player1Name,
  starterIndex = null,
  foulRule = 'respot'
) {
  return {
    players: [
      { name: player0Name || 'Joueur 1', score: 0, bestBreak: 0 },
      { name: player1Name || 'Joueur 2', score: 0, bestBreak: 0 }
    ],
    currentIndex: starterIndex ?? (Math.random() < 0.5 ? 0 : 1),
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

/**
 * Qui casse la partie suivante d'un match.
 * - 'alternate' : l'autre joueur que celui qui a cassé la partie précédente ;
 * - 'winner'    : le gagnant de la partie précédente (égalité : on alterne).
 * Renvoie null (tirage au sort) quand on ne sait pas : première partie,
 * ou casseur précédent inconnu (page rechargée) en alternance.
 *
 * @param {{ breakOrder: 'alternate'|'winner', previousStarter: number|null,
 *           lastWinners: string[]|null, names: string[] }} p
 * @returns {number|null}
 */
export function nextStarter({ breakOrder, previousStarter, lastWinners, names }) {
  if (!lastWinners) return null;
  if (breakOrder === 'winner' && lastWinners.length === 1) {
    const idx = names.indexOf(lastWinners[0]);
    if (idx !== -1) return idx;
  }
  return previousStarter === null ? null : 1 - previousStarter;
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

/** Plus aucune bille sur la table : le plus haut score gagne (ou égalité). */
function tableCleared(state) {
  return state.pocketedBalls.size + lostOf(state).size >= 15;
}

function endOnScores(newState) {
  const [p0, p1] = newState.players;
  if (p0.score === p1.score) return { kind: 'draw', score: p0.score };
  return { kind: 'win', winner: p0.score > p1.score ? p0 : p1 };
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

  const [p0, p1] = newState.players;

  // Victoire au score
  if (p0.score >= CHICAGO_TARGET_SCORE || p1.score >= CHICAGO_TARGET_SCORE) {
    return { newState, outcome: { kind: 'win', winner: p0.score > p1.score ? p0 : p1 } };
  }

  // Plus de billes sur la table
  if (tableCleared(newState)) return { newState, outcome: endOnScores(newState) };

  return { newState, outcome: { kind: 'continue' } };
}

/**
 * Faute, variante « perdue » : les billes tombées pendant la faute sortent
 * de la table sans rapporter de points, et la main passe. `balls` peut être
 * vide (faute sans bille empochée). Même outcome que pocketBall : la partie
 * s'arrête si la table est vide.
 */
export function foulLost(state, balls) {
  const lostBalls = new Set(lostOf(state));
  for (const n of balls) if (!isOut(state, n)) lostBalls.add(n);
  const newState = {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    pocketedBalls: new Set(state.pocketedBalls),
    lostBalls,
    currentIndex: state.currentIndex === 0 ? 1 : 0,
    currentBreak: 0,
    history: record(state)
  };
  if (tableCleared(newState)) return { newState, outcome: endOnScores(newState) };
  return { newState, outcome: { kind: 'continue' } };
}

/**
 * Passe la main à l'autre joueur.
 */
export function endTurn(state) {
  return {
    ...state,
    history: record(state),
    currentIndex: state.currentIndex === 0 ? 1 : 0,
    currentBreak: 0
  };
}
