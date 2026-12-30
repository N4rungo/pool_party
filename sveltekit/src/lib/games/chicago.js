import { UNDO_DEPTH } from './undo.js';
/**
 * Logique métier du jeu Chicago — extraite du composant Svelte pour rester
 * testable et lisible. Que des fonctions pures (sauf le random initial) ;
 * la réactivité est gérée côté .svelte.
 */

export const CHICAGO_TARGET_SCORE = 61;
export const CHICAGO_MAX_HISTORY = UNDO_DEPTH;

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
      { name: player0Name || 'Joueur 1', score: 0 },
      { name: player1Name || 'Joueur 2', score: 0 }
    ],
    currentIndex: starterIndex ?? (Math.random() < 0.5 ? 0 : 1),
    foulRule,
    pocketedBalls: new Set(),
    lostBalls: new Set(),
    history: []
  };
}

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

/**
 * Renvoie un snapshot deep-copy de l'état (pour pousser dans l'historique).
 */
function snapshot(state) {
  return {
    players: state.players.map((p) => ({ ...p })),
    currentIndex: state.currentIndex,
    pocketedBalls: [...state.pocketedBalls],
    lostBalls: [...lostOf(state)]
  };
}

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
 * Pousse un snapshot dans l'historique, avec rotation si plein.
 * Retourne le nouvel historique.
 */
function pushHistory(history, snap) {
  const next = [...history, snap];
  if (next.length > CHICAGO_MAX_HISTORY) next.shift();
  return next;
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
    history: pushHistory(state.history, snapshot(state))
  };
  newState.pocketedBalls.add(ballNumber);
  newState.players[newState.currentIndex].score += ballNumber;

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
    history: pushHistory(state.history, snapshot(state))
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
    history: pushHistory(state.history, snapshot(state)),
    currentIndex: state.currentIndex === 0 ? 1 : 0
  };
}

/**
 * Annule la dernière action. Renvoie l'état précédent (ou state inchangé si rien à annuler).
 */
export function undo(state) {
  if (state.history.length === 0) return state;
  const newHistory = [...state.history];
  const prev = newHistory.pop();
  return {
    ...state,
    players: prev.players,
    currentIndex: prev.currentIndex,
    pocketedBalls: new Set(prev.pocketedBalls),
    lostBalls: new Set(prev.lostBalls ?? []),
    history: newHistory
  };
}
