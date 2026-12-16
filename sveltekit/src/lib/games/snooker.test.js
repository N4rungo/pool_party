import { describe, it, expect } from 'vitest';
import {
  SNOOKER_BALLS,
  SNOOKER_HISTORY_MAX,
  createInitialState,
  maxPointsRemaining,
  undo,
  phaseLabel,
  rankedPlayers,
  pocketBall,
  multiShotPoints,
  applyMultiShot,
  getMinFault,
  applyFaultSimple,
  applyFaultExpert,
  setFreeBall,
  playFreeBall,
  endTurn,
} from './snooker.js';

const players = (...names) => names.map(name => ({ name }));
const start = (mode = 'simple', n = 2, short = false) =>
  createInitialState(players(...['A', 'B', 'C', 'D', 'E', 'F'].slice(0, n)), mode, short);

/** Applique une suite de billes empochées par le joueur actif. */
function pocketAll(state, balls) {
  let outcome;
  for (const b of balls) ({ newState: state, outcome } = pocketBall(state, b));
  return { state, outcome };
}

/** Amène l'état en phase finale (toutes les rouges sorties, rouge+noire à chaque fois). */
function toEndgame(state) {
  while (state.redsRemaining > 0) {
    state = pocketAll(state, ['red', 'black']).state;
  }
  return state;
}

describe('snooker — état initial', () => {
  it('15 rouges en mode normal, phase rouge, joueur 0', () => {
    const s = start('simple');
    expect(s).toMatchObject({
      currentIndex: 0, totalReds: 15, redsRemaining: 15, phase: 'red',
      endgameColorIdx: 0, mode: 'simple', freeBallActive: false, mustReplay: false,
      history: [],
    });
    expect(s.players).toEqual([
      { name: 'A', score: 0, currentBreak: 0, bestBreak: 0 },
      { name: 'B', score: 0, currentBreak: 0, bestBreak: 0 },
    ]);
  });

  it('6 rouges en mode court', () => {
    const s = start('expert', 2, true);
    expect(s.totalReds).toBe(6);
    expect(s.redsRemaining).toBe(6);
    expect(s.mode).toBe('expert');
  });

  it("nom vide → 'Joueur'", () => {
    const s = createInitialState([{ name: '' }, { name: 'B' }], 'simple');
    expect(s.players[0].name).toBe('Joueur');
  });
});

describe('snooker — maxPointsRemaining', () => {
  it('147 au départ, 75 en mode court', () => {
    expect(maxPointsRemaining(start())).toBe(147);
    expect(maxPointsRemaining(start('simple', 2, true))).toBe(6 * 8 + 27);
  });

  it('en phase finale : somme des couleurs restantes', () => {
    let s = toEndgame(start());
    expect(s.phase).toBe('endgame');
    expect(maxPointsRemaining(s)).toBe(27);
    s = pocketAll(s, ['yellow', 'green']).state;
    expect(maxPointsRemaining(s)).toBe(4 + 5 + 6 + 7);
  });

  it('en phase couleur, ne compte que les rouges restantes', () => {
    const s = pocketBall(start(), 'red').newState;
    expect(s.phase).toBe('color');
    expect(maxPointsRemaining(s)).toBe(14 * 8 + 27);
  });
});

describe('snooker — pocketBall', () => {
  it('rouge : +1, break +1, passe en phase couleur, une rouge de moins', () => {
    const { newState, outcome } = pocketBall(start(), 'red');
    expect(outcome).toEqual({ kind: 'continue' });
    expect(newState.redsRemaining).toBe(14);
    expect(newState.phase).toBe('color');
    expect(newState.players[0]).toMatchObject({ score: 1, currentBreak: 1, bestBreak: 1 });
    expect(newState.players[1].score).toBe(0);
    expect(newState.currentIndex).toBe(0);
  });

  it('couleur après rouge : points de la couleur, retour en phase rouge', () => {
    const { state } = pocketAll(start(), ['red', 'pink']);
    expect(state.phase).toBe('red');
    expect(state.players[0]).toMatchObject({ score: 7, currentBreak: 7, bestBreak: 7 });
  });

  it('dernière rouge → phase couleur, puis la couleur → phase finale', () => {
    let s = start('simple', 2, true);
    for (let i = 0; i < 5; i++) s = pocketAll(s, ['red', 'black']).state;
    s = pocketBall(s, 'red').newState;
    expect(s.redsRemaining).toBe(0);
    expect(s.phase).toBe('color');
    s = pocketBall(s, 'blue').newState;
    expect(s.phase).toBe('endgame');
    expect(s.endgameColorIdx).toBe(0);
  });

  it('phase finale : les couleurs avancent dans l’ordre, la noire termine la partie', () => {
    let s = toEndgame(start());
    const colors = ['yellow', 'green', 'brown', 'blue', 'pink'];
    colors.forEach((c, i) => {
      const r = pocketBall(s, c);
      expect(r.outcome.kind).toBe('continue');
      s = r.newState;
      expect(s.endgameColorIdx).toBe(i + 1);
    });
    const { newState, outcome } = pocketBall(s, 'black');
    expect(outcome.kind).toBe('win');
    expect(outcome.winner.name).toBe('A');
    expect(newState.players[0].score).toBe(147);
    // Break maximum : 147 d'affilée
    expect(newState.players[0].bestBreak).toBe(147);
    // La phase / endgameColorIdx ne sont pas mis à jour à la victoire
    expect(newState.endgameColorIdx).toBe(5);
  });

  it('victoire : le meilleur score gagne, même si ce n’est pas le joueur actif', () => {
    let s = start('simple', 2, true);
    s = pocketAll(s, ['red', 'black', 'red', 'black']).state; // A = 16
    s = endTurn(s);
    s = toEndgame(s); // B = 4 × 8 = 32
    s = pocketAll(s, ['yellow', 'green', 'brown', 'blue', 'pink']).state;
    s = endTurn(s); // A joue la noire
    const { outcome } = pocketBall(s, 'black');
    expect(outcome.winner.name).toBe('B');
  });

  it('égalité finale : le premier joueur dans l’ordre gagne (tri stable)', () => {
    let s = start('simple', 2, true);
    s = { ...s, phase: 'endgame', redsRemaining: 0, endgameColorIdx: 5 };
    s = { ...s, players: [{ ...s.players[0], score: 10 }, { ...s.players[1], score: 3 }], currentIndex: 1 };
    const { outcome } = pocketBall(s, 'black'); // B = 10
    expect(outcome.winner.name).toBe('A');
  });

  it('toute action efface free ball et mustReplay', () => {
    const s = { ...start(), freeBallActive: true, mustReplay: true };
    const n = pocketBall(s, 'red').newState;
    expect(n.freeBallActive).toBe(false);
    expect(n.mustReplay).toBe(false);
  });

  it('bestBreak ne redescend pas', () => {
    let s = pocketAll(start(), ['red', 'black', 'red', 'black']).state; // break 16
    s = endTurn(s);
    s = endTurn(s);
    s = pocketAll(s, ['red', 'yellow']).state;
    expect(s.players[0]).toMatchObject({ currentBreak: 3, bestBreak: 16, score: 19 });
  });
});

describe('snooker — multi-shot', () => {
  it('multiShotPoints additionne rouges et couleurs cochées', () => {
    expect(multiShotPoints({ reds: 2, colors: { pink: true, black: true, blue: false } }))
      .toEqual({ redPts: 2, colorPts: 13, total: 15 });
    expect(multiShotPoints({ reds: 0, colors: {} })).toEqual({ redPts: 0, colorPts: 0, total: 0 });
  });

  it('applyMultiShot retire les rouges, ajoute les points et passe en phase couleur', () => {
    const { newState, points } = applyMultiShot(start(), { reds: 3, colors: { green: true } });
    expect(points).toBe(6);
    expect(newState.redsRemaining).toBe(12);
    expect(newState.phase).toBe('color');
    expect(newState.players[0]).toMatchObject({ score: 6, currentBreak: 6, bestBreak: 6 });
    expect(newState.history).toHaveLength(1);
  });

  it('applyMultiShot ne borne pas redsRemaining (comportement actuel)', () => {
    const s = { ...start(), redsRemaining: 1 };
    expect(applyMultiShot(s, { reds: 3, colors: {} }).newState.redsRemaining).toBe(-2);
  });
});

describe('snooker — fautes', () => {
  it('getMinFault : 4 en phase rouge/couleur, max(4, couleur) en phase finale', () => {
    let s = start();
    expect(getMinFault(s)).toBe(4);
    expect(getMinFault(pocketBall(s, 'red').newState)).toBe(4);
    s = toEndgame(s);
    expect(getMinFault(s)).toBe(4); // jaune (2)
    s = { ...s, endgameColorIdx: 3 };
    expect(getMinFault(s)).toBe(5); // bleue
    s = { ...s, endgameColorIdx: 5 };
    expect(getMinFault(s)).toBe(7); // noire
    expect(getMinFault({ ...s, phase: '???' })).toBe(4);
  });

  it('faute simple : tous les adversaires prennent les points, break validé, main au suivant, phase rouge', () => {
    let s = start('simple', 3);
    s = pocketAll(s, ['red', 'black']).state;
    s = pocketBall(s, 'red').newState; // A en phase couleur, break 9
    const { newState } = applyFaultSimple(s, 5);
    expect(newState.players.map(p => p.score)).toEqual([9, 5, 5]);
    expect(newState.players[0]).toMatchObject({ currentBreak: 0, bestBreak: 9 });
    expect(newState.currentIndex).toBe(1);
    expect(newState.phase).toBe('red');
    expect(newState.redsRemaining).toBe(13);
  });

  it('faute simple avec rouges tombées : retirées de la table, jamais négatif', () => {
    let s = start('simple', 2, true);
    let { newState } = applyFaultSimple(s, 4, 2);
    expect(newState.redsRemaining).toBe(4);
    ({ newState } = applyFaultSimple({ ...s, redsRemaining: 1 }, 4, 3));
    expect(newState.redsRemaining).toBe(0);
    expect(newState.phase).toBe('endgame');
  });

  it('faute simple : le dernier joueur passe la main au premier', () => {
    const s = { ...start('simple', 3), currentIndex: 2 };
    expect(applyFaultSimple(s, 4).newState.currentIndex).toBe(0);
  });

  it('faute expert + rejouer : le fautif garde la main, mustReplay, phase conservée', () => {
    let s = pocketBall(start('expert'), 'red').newState; // phase couleur
    const { newState, askFreeBall } = applyFaultExpert(s, 4, true);
    expect(askFreeBall).toBe(false);
    expect(newState.currentIndex).toBe(0);
    expect(newState.mustReplay).toBe(true);
    expect(newState.phase).toBe('color');
    expect(newState.players.map(p => p.score)).toEqual([1, 4]);
    expect(newState.players[0].currentBreak).toBe(0);
  });

  it('faute expert + rejouer avec la dernière rouge tombée → phase finale', () => {
    const s = { ...start('expert'), redsRemaining: 1 };
    const { newState } = applyFaultExpert(s, 4, true, 1);
    expect(newState.redsRemaining).toBe(0);
    expect(newState.phase).toBe('endgame');
  });

  it('faute expert sans rejouer : main au suivant, free ball proposée en phase rouge ou finale seulement', () => {
    let s = start('expert');
    let r = applyFaultExpert(s, 4, false);
    expect(r.askFreeBall).toBe(true);
    expect(r.newState.currentIndex).toBe(1);
    expect(r.newState.phase).toBe('red');
    expect(r.newState.mustReplay).toBe(false);

    s = pocketBall(s, 'red').newState;
    r = applyFaultExpert(s, 4, false);
    expect(r.askFreeBall).toBe(false);
    expect(r.newState.phase).toBe('red');

    s = toEndgame(start('expert'));
    r = applyFaultExpert(s, 4, false);
    expect(r.askFreeBall).toBe(true);
    expect(r.newState.phase).toBe('endgame');
  });
});

describe('snooker — free ball', () => {
  it('setFreeBall ne touche qu’au drapeau (et pas à l’historique)', () => {
    const s = start();
    expect(setFreeBall(s, true)).toEqual({ ...s, freeBallActive: true });
    expect(setFreeBall(s, false).freeBallActive).toBe(false);
  });

  it('free ball en phase rouge : +1 et phase couleur', () => {
    const s = setFreeBall(start(), true);
    const n = playFreeBall(s);
    expect(n.players[0]).toMatchObject({ score: 1, currentBreak: 1 });
    expect(n.phase).toBe('color');
    expect(n.freeBallActive).toBe(false);
    expect(n.redsRemaining).toBe(15);
  });

  it('free ball en phase finale : valeur de la couleur courante, couleur toujours à jouer', () => {
    let s = toEndgame(start());
    s = { ...s, endgameColorIdx: 2 }; // marron
    const before = s.players[0].score;
    const n = playFreeBall(s);
    expect(n.players[0].score).toBe(before + 4);
    expect(n.phase).toBe('endgame');
    expect(n.endgameColorIdx).toBe(2);
  });

  it('free ball en phase couleur : 0 point (cas non prévu)', () => {
    const s = pocketBall(start(), 'red').newState;
    const n = playFreeBall(s);
    expect(n.players[0].score).toBe(1);
    expect(n.phase).toBe('color');
  });
});

describe('snooker — fin de tour', () => {
  it('endTurn : break remis à 0 (mais validé), joueur suivant, phase rouge', () => {
    let s = pocketBall(start(), 'red').newState;
    s = endTurn(s);
    expect(s.currentIndex).toBe(1);
    expect(s.phase).toBe('red');
    expect(s.players[0]).toMatchObject({ currentBreak: 0, bestBreak: 1 });
  });

  it('endTurn après la dernière rouge (phase couleur) → phase finale', () => {
    let s = { ...start(), redsRemaining: 1 };
    s = pocketBall(s, 'red').newState;
    s = endTurn(s);
    expect(s.phase).toBe('endgame');
  });

  it('endTurn en phase finale reste en phase finale', () => {
    const s = endTurn(toEndgame(start()));
    expect(s.phase).toBe('endgame');
  });
});

describe('snooker — undo et historique', () => {
  it('undo restaure exactement l’état précédent', () => {
    const s0 = start('expert', 3);
    const s1 = pocketBall(s0, 'red').newState;
    const s2 = applyFaultExpert(s1, 6, false).newState;
    const back = undo(s2);
    const { history: h1, ...rest1 } = s1;
    const { history: hb, ...restB } = back;
    expect(restB).toEqual(rest1);
    expect(hb).toHaveLength(h1.length);
    expect(undo(back)).toMatchObject({ redsRemaining: 15, phase: 'red', history: [] });
  });

  it('undo sans historique : état inchangé', () => {
    const s = start();
    expect(undo(s)).toBe(s);
  });

  it(`historique limité à ${SNOOKER_HISTORY_MAX} entrées`, () => {
    let s = start();
    for (let i = 0; i < 15; i++) s = endTurn(s);
    expect(s.history).toHaveLength(SNOOKER_HISTORY_MAX);
  });

  it('setFreeBall et undo : la free ball est restaurée avec le snapshot', () => {
    let s = start('expert');
    s = applyFaultExpert(s, 4, false).newState;
    s = setFreeBall(s, true);
    s = playFreeBall(s);
    s = undo(s);
    expect(s.freeBallActive).toBe(true);
  });
});

describe('snooker — helpers d’affichage', () => {
  it('phaseLabel', () => {
    let s = start();
    expect(phaseLabel(s)).toBe('🔴 Jouer une rouge');
    expect(phaseLabel(pocketBall(s, 'red').newState)).toBe('🔵 Jouer une couleur');
    s = toEndgame(s);
    expect(phaseLabel(s)).toBe('Phase finale — jouer : Jaune (2 pts)');
    expect(phaseLabel({ ...s, phase: 'x' })).toBe('');
  });

  it('rankedPlayers trie par score décroissant sans muter', () => {
    let s = start('simple', 3);
    s = applyFaultSimple(s, 4).newState; // B=4, C=4, main à B
    s = pocketAll(s, ['red', 'black']).state; // B = 12
    const ranked = rankedPlayers(s);
    expect(ranked.map(p => p.name)).toEqual(['B', 'C', 'A']);
    expect(s.players.map(p => p.name)).toEqual(['A', 'B', 'C']);
  });

  it('valeurs des billes', () => {
    expect(Object.values(SNOOKER_BALLS).map(b => b.points)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
