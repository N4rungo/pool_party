/**
 * Logique métier du Snooker.
 *
 * 3 phases de jeu :
 *  - 'red'     → le joueur doit jouer une rouge (ou multi-rouges).
 *  - 'color'   → le joueur doit jouer une couleur (la couleur empochée
 *                est remise sur sa case).
 *  - 'endgame' → toutes les rouges sont sorties, on joue les couleurs
 *                dans l'ordre (jaune→verte→marron→bleue→rose→noire).
 *                Cette fois, les couleurs ne sont PAS remises.
 *
 * Faute : valeur minimale 4, sinon valeur de la bille concernée
 * (jusqu'à 7 pour la noire).
 *
 * Modes :
 *  - 'simple' : les autres joueurs reçoivent automatiquement les points.
 *  - 'expert' : le joueur lésé peut choisir entre prendre les points ou
 *               faire rejouer le fautif, depuis la position d'origine (les
 *               billes sont replacées) ou depuis la nouvelle position. En
 *               phase 'red' ou 'endgame', on lui propose aussi la free ball.
 *
 * En équipes (createTeamState) : les équipes alternent (A1, B1, A2, B2…),
 * les points d'une faute vont à l'équipe adverse (`teams[t].fouls`), et le
 * score d'une équipe est la somme des points de ses joueurs plus ces points
 * de faute.
 *
 * Égalité en fin de frame : la partie propose de remettre la noire en jeu
 * (seuls les joueurs à égalité la jouent ; noire empochée = victoire,
 * faute = fin de la frame) ou de déclarer le match nul.
 */

import { PLAYER_LIMIT } from '../games.js';
import { undoable } from './undo.js';
import { teamPlayers, nextTurn } from './teamPlay.js';

export const SNOOKER_BALLS = {
  red: { id: 'red', points: 1, icon: 'assets/rouge.png', label: 'Rouge' },
  yellow: { id: 'yellow', points: 2, icon: 'assets/jaune.png', label: 'Jaune' },
  green: { id: 'green', points: 3, icon: 'assets/verte.png', label: 'Verte' },
  brown: { id: 'brown', points: 4, icon: 'assets/marron.png', label: 'Marron' },
  blue: { id: 'blue', points: 5, icon: 'assets/bleue.png', label: 'Bleue' },
  pink: { id: 'pink', points: 6, icon: 'assets/rose.png', label: 'Rose' },
  black: { id: 'black', points: 7, icon: 'assets/noire.png', label: 'Noire' }
};

export const SNOOKER_COLORS_ORDER = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];

export const SNOOKER_TOTAL_REDS = 15;
export const SNOOKER_TOTAL_REDS_SHORT = 6;
export const SNOOKER_MIN_PLAYERS = 2;
// Limite technique ; le maximum recommandé est dans #lib/games.js
export const SNOOKER_MAX_PLAYERS = PLAYER_LIMIT;
export const SNOOKER_DEFAULT_PLAYERS = 2;

export const SNOOKER_MIN_FAULT = 4;

// Somme des points des couleurs (jaune..noire) : 2+3+4+5+6+7
const SNOOKER_COLORS_POINTS_SUM = SNOOKER_COLORS_ORDER.reduce(
  (sum, c) => sum + SNOOKER_BALLS[c].points,
  0
);

/**
 * Crée l'état initial à partir des joueurs configurés et du mode.
 * `shortMode` = true → seulement 6 rouges sur la table.
 */
export function createInitialState(setupPlayers, mode, shortMode = false) {
  const totalReds = shortMode ? SNOOKER_TOTAL_REDS_SHORT : SNOOKER_TOTAL_REDS;
  return {
    players: setupPlayers.map((p) => ({
      name: p.name || 'Joueur',
      score: 0,
      currentBreak: 0,
      bestBreak: 0
    })),
    currentIndex: 0,
    totalReds,
    redsRemaining: totalReds,
    phase: 'red', // 'red' | 'color' | 'endgame'
    endgameColorIdx: 0, // 0 → jaune, ..., 5 → noire
    mode, // 'simple' | 'expert'

    // États transitoires d'expertise / free ball
    freeBallActive: false, // true = le bouton « Free Ball » est dispo
    mustReplay: false, // true = on affiche « X rejoue (faute) »

    // Noire remise en jeu après une égalité : indices des joueurs qui la
    // disputent (null = partie normale).
    respotPlayers: null,

    history: []
  };
}

/**
 * Nombre de points maximal restant en jeu.
 * Avant la phase finale : pour chaque rouge restante, on peut au mieux
 * enchaîner rouge (1) + noire (7), plus les points des couleurs restantes.
 * En phase finale : uniquement la somme des couleurs pas encore jouées
 * (jouées dans l'ordre, non remises).
 */
export function maxPointsRemaining(state) {
  if (state.phase === 'endgame') {
    return SNOOKER_COLORS_ORDER.slice(state.endgameColorIdx).reduce(
      (sum, c) => sum + SNOOKER_BALLS[c].points,
      0
    );
  }
  return (
    state.redsRemaining * (SNOOKER_BALLS.red.points + SNOOKER_BALLS.black.points) +
    SNOOKER_COLORS_POINTS_SUM
  );
}

/**
 * Partie en équipes. `teams` : noms des joueurs de chaque équipe, dans leur
 * ordre de passage ; `starterTeam` casse.
 * @param {{ label: string, players: string[] }[]} teams
 */
export function createTeamState(teams, mode, shortMode = false, { starterTeam = 0 } = {}) {
  const {
    players,
    teams: teamList,
    rotation
  } = teamPlayers(teams, starterTeam, (name, team) => ({
    name,
    score: 0,
    currentBreak: 0,
    bestBreak: 0,
    team
  }));
  return {
    ...createInitialState(players, mode, shortMode),
    players,
    teams: teamList.map((tm) => ({ ...tm, fouls: 0 })),
    rotation,
    turn: 0,
    currentIndex: rotation[0]
  };
}

/** Score d'une équipe : les points de ses joueurs et ceux des fautes adverses. */
export const teamScore = (state, t) =>
  state.teams[t].members.reduce((sum, i) => sum + state.players[i].score, state.teams[t].fouls);

/** Équipe du joueur actif (null hors mode équipe). */
export const currentTeam = (state) => (state.teams ? state.players[state.currentIndex].team : null);

// ── Annulation (#lib/games/undo.js) ────────────────────────────
const { record, undo } = undoable([
  'players',
  'currentIndex',
  'redsRemaining',
  'phase',
  'endgameColorIdx',
  'freeBallActive',
  'mustReplay',
  'respotPlayers',
  'teams',
  'turn'
]);
export { undo };

// ── Helpers ─────────────────────────────────────────────
function bumpBestBreak(player) {
  if (player.currentBreak > player.bestBreak) {
    return { ...player, bestBreak: player.currentBreak };
  }
  return player;
}

function endgameLabel(state) {
  const ball = SNOOKER_COLORS_ORDER[state.endgameColorIdx];
  return SNOOKER_BALLS[ball];
}

/**
 * Phase en cours, sous forme de clé i18n (`snooker.phase.*`) + valeurs.
 * En phase finale, `ball` est l'id de la bille à jouer (à traduire via
 * `snooker.balls.<id>`). Renvoie null pour une phase inconnue.
 */
export function phaseLabel(state) {
  if (state.phase === 'red') return { key: 'snooker.phase.red' };
  if (state.phase === 'color') return { key: 'snooker.phase.color' };
  if (state.phase === 'endgame') {
    const b = endgameLabel(state);
    return { key: 'snooker.phase.endgame', ball: b.id, points: b.points };
  }
  return null;
}

export function rankedPlayers(state) {
  return [...state.players].sort((a, b) => b.score - a.score);
}

/**
 * Indices des joueurs à égalité en tête (au moins 2), ou null si un joueur
 * est seul en tête.
 */
export function tiedLeaders(state) {
  const best = Math.max(...state.players.map((p) => p.score));
  const tied = state.players
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.score === best)
    .map(({ i }) => i);
  return tied.length > 1 ? tied : null;
}

/**
 * Issue d'une frame terminée :
 *  - { kind: 'win', winner }
 *  - { kind: 'tie', players: [indices], score } si plusieurs joueurs à égalité
 */
function frameOutcome(state) {
  if (state.teams) {
    const a = teamScore(state, 0);
    const b = teamScore(state, 1);
    if (a === b) return { kind: 'tie', players: state.players.map((_, i) => i), score: a };
    return { kind: 'teamWin', winner: a > b ? 0 : 1 };
  }
  const tied = tiedLeaders(state);
  if (tied) {
    return { kind: 'tie', players: tied, score: state.players[tied[0]].score };
  }
  return { kind: 'win', winner: rankedPlayers(state)[0] };
}

/**
 * Joueur suivant : dans l'ordre normal, ou parmi les seuls joueurs qui
 * disputent la noire remise en jeu.
 */
function passTurn(state) {
  // en équipes, la rotation continue, noire remise en jeu comprise
  if (state.teams) return nextTurn(state);
  if (state.respotPlayers) {
    const pos = state.respotPlayers.indexOf(state.currentIndex);
    return { currentIndex: state.respotPlayers[(pos + 1) % state.respotPlayers.length] };
  }
  return { currentIndex: (state.currentIndex + 1) % state.players.length };
}

/**
 * Points d'une faute : à chacun des autres joueurs (ceux qui disputent la
 * noire remise en jeu, le cas échéant), ou à l'équipe adverse. Le break du
 * fautif est validé puis remis à 0. Renvoie { players, teams }.
 */
function creditFault(state, value) {
  const faulterIdx = state.currentIndex;
  const gets = (i) =>
    !state.teams && i !== faulterIdx && (!state.respotPlayers || state.respotPlayers.includes(i));
  const players = state.players.map((p, i) => {
    if (i === faulterIdx) return bumpBestBreak({ ...p, currentBreak: 0 });
    return gets(i) ? { ...p, score: p.score + value } : p;
  });
  const faulterTeam = currentTeam(state);
  const teams = state.teams?.map((tm, t) =>
    t === faulterTeam ? tm : { ...tm, fouls: tm.fouls + value }
  );
  return { players, teams };
}

// ── Empocher une bille ──────────────────────────────────
/**
 * Renvoie { newState, outcome } où outcome est :
 *  - { kind: 'continue' }
 *  - { kind: 'win', winner }
 *  - { kind: 'tie', players, score } (cf. respotBlack)
 */
export function pocketBall(state, ballId) {
  const newHistory = record(state);
  const pts = SNOOKER_BALLS[ballId].points;
  let players = state.players.map((p, i) => {
    if (i !== state.currentIndex) return p;
    let np = { ...p, score: p.score + pts, currentBreak: p.currentBreak + pts };
    return bumpBestBreak(np);
  });

  let phase = state.phase;
  let redsRemaining = state.redsRemaining;
  let endgameColorIdx = state.endgameColorIdx;
  let freeBallActive = false; // toute action consomme la free ball
  let mustReplay = false;

  if (ballId === 'red') {
    redsRemaining--;
    phase = redsRemaining > 0 ? 'color' : 'color'; // après une rouge, on joue une couleur
    // Note : si redsRemaining = 0, après la couleur suivante on bascule en endgame
  } else {
    // Couleur empochée
    if (state.phase === 'color') {
      // Remise en jeu de la couleur, retour à 'red' (ou endgame si plus de rouges)
      phase = redsRemaining > 0 ? 'red' : 'endgame';
    } else if (state.phase === 'endgame') {
      endgameColorIdx++;
      if (endgameColorIdx >= SNOOKER_COLORS_ORDER.length) {
        // Plus de couleurs → fin de partie
        const newState = {
          ...state,
          players,
          history: newHistory,
          freeBallActive: false,
          mustReplay: false
        };
        return { newState, outcome: frameOutcome(newState) };
      }
      phase = 'endgame';
    }
  }

  return {
    newState: {
      ...state,
      players,
      history: newHistory,
      phase,
      redsRemaining,
      endgameColorIdx,
      freeBallActive,
      mustReplay
    },
    outcome: { kind: 'continue' }
  };
}

// ── Coup multiple (plusieurs rouges en un coup) ───────
// Plusieurs rouges empochées sur le même coup : légal, 1 point chacune.
// Une couleur avec, ou plusieurs couleurs, c'est une faute : elles ne sont
// pas proposées ici. Les anciennes sauvegardes peuvent avoir `colors` :
// on l'ignore.
/**
 * Calcule les points d'un multi-shot { reds, colors: { [colorId]: bool } }.
 */
export function multiShotPoints(multiShot) {
  const redPts = multiShot.reds * SNOOKER_BALLS.red.points;
  return { redPts, total: redPts };
}

/**
 * Applique un multi-shot. Reds sont soustraites, points ajoutés, phase passée
 * à 'color' (la couleur du dernier coup est remise en jeu pour le coup suivant).
 */
export function applyMultiShot(state, multiShot) {
  const newHistory = record(state);
  // pas plus de rouges que sur la table
  const reds = Math.min(multiShot.reds, state.redsRemaining);
  const { total } = multiShotPoints({ reds });

  let players = state.players.map((p, i) => {
    if (i !== state.currentIndex) return p;
    let np = { ...p, score: p.score + total, currentBreak: p.currentBreak + total };
    return bumpBestBreak(np);
  });

  return {
    newState: {
      ...state,
      players,
      history: newHistory,
      redsRemaining: state.redsRemaining - reds,
      phase: 'color', // après un multi-shot, on est en phase couleur (cf. règle)
      freeBallActive: false,
      mustReplay: false
    },
    points: total
  };
}

// ── Faute ────────────────────────────────────────────────
/**
 * Valeur minimale d'une faute selon la phase.
 */
export function getMinFault(state) {
  if (state.phase === 'red') return SNOOKER_MIN_FAULT;
  if (state.phase === 'color') return SNOOKER_MIN_FAULT;
  if (state.phase === 'endgame') {
    return Math.max(SNOOKER_MIN_FAULT, endgameLabel(state).points);
  }
  return SNOOKER_MIN_FAULT;
}

/**
 * Applique une faute en MODE SIMPLE :
 * - reset le break du fautif
 * - les autres joueurs reçoivent `value` points
 * - passe la main au suivant
 * `redsPocketed` : nombre de rouges empochées pendant la faute, retirées
 * définitivement de la table (elles ne comptent pas et ne sont pas remises).
 */
export function applyFaultSimple(state, value, redsPocketed = 0) {
  const newHistory = record(state);
  const { players, teams } = creditFault(state, value);

  const redsRemaining = Math.max(0, state.redsRemaining - redsPocketed);

  // Le break vient d'être validé pour le fautif via bumpBestBreak.
  // On passe la main avec recalcul de phase.
  const phase = redsRemaining > 0 ? 'red' : 'endgame';

  return {
    newState: {
      ...state,
      players,
      teams,
      history: newHistory,
      phase,
      redsRemaining,
      ...passTurn(state),
      mustReplay: false,
      freeBallActive: false
    }
  };
}

/**
 * Choix du joueur lésé après une faute en mode expert.
 *  - 'take'          : il prend les points et joue.
 *  - 'replayOrigin'  : le fautif rejoue depuis la position d'origine :
 *                      toutes les billes empochées pendant la faute sont
 *                      replacées, la phase ne change pas.
 *  - 'replayNew'     : le fautif rejoue depuis la nouvelle position : les
 *                      rouges empochées pendant la faute restent hors de la
 *                      table, et il doit jouer une rouge (ou la couleur de la
 *                      phase finale s'il n'en reste plus).
 */
export const EXPERT_FAULT_CHOICES = ['take', 'replayOrigin', 'replayNew'];

/**
 * Applique une faute en MODE EXPERT selon le choix du lésé (cf.
 * EXPERT_FAULT_CHOICES). Dans tous les cas, les autres joueurs reçoivent
 * `value` points et le break du fautif est validé puis remis à 0.
 * Renvoie { newState, askFreeBall } : askFreeBall = true quand la main passe
 * en phase 'red' ou 'endgame' (on peut alors proposer la free ball).
 */
export function applyFaultExpert(state, value, choice, redsPocketed = 0) {
  const newHistory = record(state);
  // Les autres joueurs (ou l'équipe adverse) prennent les points
  const { players, teams } = creditFault(state, value);

  if (choice === 'replayOrigin') {
    return {
      newState: {
        ...state,
        players,
        teams,
        history: newHistory,
        mustReplay: true,
        freeBallActive: false
      },
      askFreeBall: false
    };
  }

  const redsRemaining = Math.max(0, state.redsRemaining - redsPocketed);
  const phase = redsRemaining > 0 ? 'red' : 'endgame';

  if (choice === 'replayNew') {
    return {
      newState: {
        ...state,
        players,
        teams,
        history: newHistory,
        redsRemaining,
        phase,
        mustReplay: true,
        freeBallActive: false
      },
      askFreeBall: false
    };
  }

  // 'take' : le joueur suivant prend la main
  const askFreeBall = state.phase === 'red' || state.phase === 'endgame';

  return {
    newState: {
      ...state,
      players,
      teams,
      history: newHistory,
      redsRemaining,
      phase,
      ...passTurn(state),
      mustReplay: false,
      freeBallActive: false
    },
    askFreeBall
  };
}

// ── Égalité : noire remise en jeu ───────────────────────
/**
 * Après une issue { kind: 'tie' }, remet la noire en jeu : seuls les joueurs
 * à égalité la disputent, `starterIdx` (tiré au sort parmi eux par défaut)
 * commence. Ne pousse rien dans l'historique : un undo revient avant le coup
 * qui a terminé la frame.
 */
export function respotBlack(state, tiedPlayers, starterIdx = null, random = Math.random) {
  let turn = {};
  if (state.teams) {
    // en équipes : le prochain joueur de l'une ou l'autre équipe, au sort
    const pick = starterIdx ?? (random() < 0.5 ? 1 : 2);
    const k = (state.turn + pick) % state.rotation.length;
    turn = { turn: k, currentIndex: state.rotation[k] };
  }
  const starter =
    turn.currentIndex ?? starterIdx ?? tiedPlayers[Math.floor(random() * tiedPlayers.length)];
  return {
    ...state,
    ...turn,
    players: state.players.map((p) => ({ ...p, currentBreak: 0 })),
    phase: 'endgame',
    endgameColorIdx: SNOOKER_COLORS_ORDER.length - 1,
    respotPlayers: [...tiedPlayers],
    currentIndex: starter,
    freeBallActive: false,
    mustReplay: false
  };
}

/**
 * Faute sur la noire remise en jeu : elle termine la frame. Les autres
 * joueurs qui disputent la noire reçoivent `value` points.
 * Renvoie { newState, outcome } (outcome : 'win', ou 'tie' s'ils étaient
 * plus de deux à égalité).
 */
export function applyFaultRespot(state, value) {
  const newHistory = record(state);
  const { players, teams } = creditFault(state, value);
  const newState = {
    ...state,
    players,
    teams,
    history: newHistory,
    mustReplay: false,
    freeBallActive: false
  };
  return { newState, outcome: frameOutcome(newState) };
}

/**
 * Active ou non la free ball après une faute expert.
 */
export function setFreeBall(state, useFreeBall) {
  return { ...state, freeBallActive: useFreeBall };
}

/**
 * Joue la free ball : ajoute des points (1 en phase red, sinon valeur de
 * la couleur courante en endgame). En endgame, la couleur courante reste
 * à jouer (endgameColorIdx ne change pas).
 */
export function playFreeBall(state) {
  const newHistory = record(state);

  let pts = 0;
  let phase = state.phase;
  if (state.phase === 'red') {
    pts = 1;
    phase = 'color'; // après une free ball en phase rouge, on joue une couleur
  } else if (state.phase === 'endgame') {
    pts = endgameLabel(state).points;
    // phase reste 'endgame', endgameColorIdx ne bouge pas
  }

  let players = state.players.map((p, i) => {
    if (i !== state.currentIndex) return p;
    let np = { ...p, score: p.score + pts, currentBreak: p.currentBreak + pts };
    return bumpBestBreak(np);
  });

  return {
    ...state,
    players,
    history: newHistory,
    phase,
    freeBallActive: false,
    mustReplay: false
  };
}

// ── Passer la main volontairement ───────────────────────
export function endTurn(state) {
  const newHistory = record(state);
  return nextPlayerInternal({ ...state, history: newHistory });
}

/**
 * Helper interne : passe au joueur suivant, reset breaks et flags.
 * Recalcule la phase en fonction des rouges restantes.
 */
function nextPlayerInternal(state) {
  const players = state.players.map((p, i) =>
    i === state.currentIndex ? bumpBestBreak({ ...p, currentBreak: 0 }) : p
  );

  let phase = state.phase;
  if (state.redsRemaining > 0) {
    phase = 'red';
  } else if (state.redsRemaining === 0 && state.phase === 'color') {
    phase = 'endgame';
  }

  return {
    ...state,
    players,
    ...passTurn(state),
    phase,
    mustReplay: false,
    freeBallActive: false
  };
}
