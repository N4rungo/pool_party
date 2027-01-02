import { describe, it, expect, vi } from 'vitest';
import {
  SNOOKER_BALLS,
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
  respotBlack,
  applyFaultRespot,
  tiedLeaders,
  setFreeBall,
  playFreeBall,
  endTurn
} from './snooker.js';
import { UNDO_DEPTH } from './undo.js';
import * as snooker from './snooker.js';

const players = (...names) => names.map((name) => ({ name }));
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
      currentIndex: 0,
      totalReds: 15,
      redsRemaining: 15,
      phase: 'red',
      endgameColorIdx: 0,
      mode: 'simple',
      freeBallActive: false,
      mustReplay: false,
      history: []
    });
    expect(s.players).toEqual([
      { name: 'A', score: 0, currentBreak: 0, bestBreak: 0 },
      { name: 'B', score: 0, currentBreak: 0, bestBreak: 0 }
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

  it('égalité finale : issue « tie » avec les joueurs à égalité', () => {
    let s = start('simple', 3, true);
    s = { ...s, phase: 'endgame', redsRemaining: 0, endgameColorIdx: 5 };
    s = {
      ...s,
      players: s.players.map((p, i) => ({ ...p, score: [10, 3, 10][i] })),
      currentIndex: 1
    };
    expect(tiedLeaders(s)).toEqual([0, 2]);
    const r = pocketBall(s, 'black'); // B = 10 → égalité à trois
    expect(r.outcome).toEqual({ kind: 'tie', players: [0, 1, 2], score: 10 });
    expect(tiedLeaders({ ...s, players: s.players.map((p, i) => ({ ...p, score: i })) })).toBe(
      null
    );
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
  it('multiShotPoints : 1 point par rouge, les couleurs ne comptent pas (faute)', () => {
    expect(multiShotPoints({ reds: 2 })).toEqual({ redPts: 2, total: 2 });
    // ancienne sauvegarde avec des couleurs : ignorées
    expect(multiShotPoints({ reds: 3, colors: { black: true } })).toEqual({ redPts: 3, total: 3 });
  });

  it('applyMultiShot retire les rouges, ajoute les points et passe en phase couleur', () => {
    const { newState, points } = applyMultiShot(start(), { reds: 3 });
    expect(points).toBe(3);
    expect(newState.redsRemaining).toBe(12);
    expect(newState.phase).toBe('color');
    expect(newState.players[0]).toMatchObject({ score: 3, currentBreak: 3, bestBreak: 3 });
    expect(newState.history).toHaveLength(1);
  });

  it('applyMultiShot : pas plus de rouges que sur la table', () => {
    const s = { ...start(), redsRemaining: 2 };
    const { newState, points } = applyMultiShot(s, { reds: 3 });
    expect(newState.redsRemaining).toBe(0);
    expect(points).toBe(2);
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
    expect(newState.players.map((p) => p.score)).toEqual([9, 5, 5]);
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

  it('faute expert, rejouer depuis la position d’origine : billes replacées, phase et rouges inchangées', () => {
    const s = pocketBall(start('expert'), 'red').newState; // phase couleur, 14 rouges
    const { newState, askFreeBall } = applyFaultExpert(s, 4, 'replayOrigin', 2);
    expect(askFreeBall).toBe(false);
    expect(newState.currentIndex).toBe(0);
    expect(newState.mustReplay).toBe(true);
    expect(newState.phase).toBe('color');
    expect(newState.redsRemaining).toBe(14);
    expect(newState.players.map((p) => p.score)).toEqual([1, 4]);
    expect(newState.players[0]).toMatchObject({ currentBreak: 0, bestBreak: 1 });
  });

  it('faute expert, rejouer depuis la position d’origine en phase finale : couleur inchangée', () => {
    const s = { ...toEndgame(start('expert')), endgameColorIdx: 2 };
    const { newState } = applyFaultExpert(s, 4, 'replayOrigin');
    expect(newState).toMatchObject({
      phase: 'endgame',
      endgameColorIdx: 2,
      redsRemaining: 0,
      currentIndex: 0
    });
  });

  it('faute expert, rejouer depuis la nouvelle position : rouges tombées retirées, le fautif joue une rouge', () => {
    const s = pocketBall(start('expert'), 'red').newState; // phase couleur
    const { newState, askFreeBall } = applyFaultExpert(s, 4, 'replayNew', 2);
    expect(askFreeBall).toBe(false);
    expect(newState).toMatchObject({
      currentIndex: 0,
      mustReplay: true,
      phase: 'red',
      redsRemaining: 12
    });
    expect(newState.players.map((p) => p.score)).toEqual([1, 4]);
  });

  it('faute expert, rejouer depuis la nouvelle position sans rouge restante → phase finale', () => {
    let s = { ...start('expert'), redsRemaining: 1 };
    let r = applyFaultExpert(s, 4, 'replayNew', 1);
    expect(r.newState).toMatchObject({ redsRemaining: 0, phase: 'endgame', endgameColorIdx: 0 });
    // dernière rouge empochée puis faute sur la couleur
    s = pocketBall({ ...start('expert'), redsRemaining: 1 }, 'red').newState;
    r = applyFaultExpert(s, 4, 'replayNew');
    expect(r.newState.phase).toBe('endgame');
  });

  it('faute expert, prendre les points : main au suivant, free ball proposée en phase rouge ou finale seulement', () => {
    let s = start('expert');
    let r = applyFaultExpert(s, 4, 'take');
    expect(r.askFreeBall).toBe(true);
    expect(r.newState.currentIndex).toBe(1);
    expect(r.newState.phase).toBe('red');
    expect(r.newState.mustReplay).toBe(false);

    s = pocketBall(s, 'red').newState;
    r = applyFaultExpert(s, 4, 'take');
    expect(r.askFreeBall).toBe(false);
    expect(r.newState.phase).toBe('red');

    s = toEndgame(start('expert'));
    r = applyFaultExpert(s, 4, 'take');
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
    const s2 = applyFaultExpert(s1, 6, 'take').newState;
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

  it(`historique limité à ${UNDO_DEPTH} entrées`, () => {
    let s = start();
    for (let i = 0; i < 15; i++) s = endTurn(s);
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });

  it('setFreeBall et undo : la free ball est restaurée avec le snapshot', () => {
    let s = start('expert');
    s = applyFaultExpert(s, 4, 'take').newState;
    s = setFreeBall(s, true);
    s = playFreeBall(s);
    s = undo(s);
    expect(s.freeBallActive).toBe(true);
  });
});

describe('snooker — helpers d’affichage', () => {
  it('phaseLabel', () => {
    let s = start();
    expect(phaseLabel(s)).toEqual({ key: 'snooker.phase.red' });
    expect(phaseLabel(pocketBall(s, 'red').newState)).toEqual({ key: 'snooker.phase.color' });
    s = toEndgame(s);
    expect(phaseLabel(s)).toEqual({ key: 'snooker.phase.endgame', ball: 'yellow', points: 2 });
    expect(phaseLabel({ ...s, phase: 'x' })).toBeNull();
  });

  it('rankedPlayers trie par score décroissant sans muter', () => {
    let s = start('simple', 3);
    s = applyFaultSimple(s, 4).newState; // B=4, C=4, main à B
    s = pocketAll(s, ['red', 'black']).state; // B = 12
    const ranked = rankedPlayers(s);
    expect(ranked.map((p) => p.name)).toEqual(['B', 'C', 'A']);
    expect(s.players.map((p) => p.name)).toEqual(['A', 'B', 'C']);
  });

  it('valeurs des billes', () => {
    expect(Object.values(SNOOKER_BALLS).map((b) => b.points)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('snooker — faute expert, prendre les points', () => {
  it('avec la dernière rouge tombée → phase finale, main au suivant', () => {
    const s = { ...start('expert'), redsRemaining: 1 };
    const { newState } = applyFaultExpert(s, 4, 'take', 1);
    expect(newState).toMatchObject({
      redsRemaining: 0,
      phase: 'endgame',
      currentIndex: 1,
      mustReplay: false
    });
  });
});

describe('snooker — égalité et noire remise en jeu', () => {
  /** Frame finie à égalité entre A et C (B derrière), dernier coup joué par C. */
  function tiedFrame() {
    let s = start('expert', 3, true);
    s = { ...s, phase: 'endgame', redsRemaining: 0, endgameColorIdx: 5, currentIndex: 1 };
    s = {
      ...s,
      players: s.players.map((p, i) => ({
        ...p,
        score: [40, 20, 33][i],
        currentBreak: i === 1 ? 7 : 0
      }))
    };
    s = endTurn(s); // main à C
    return pocketBall(s, 'black'); // C = 40
  }

  it('respotBlack : seuls les joueurs à égalité, noire à jouer, breaks remis à 0', () => {
    const { newState, outcome } = tiedFrame();
    expect(outcome).toEqual({ kind: 'tie', players: [0, 2], score: 40 });
    const s = respotBlack(newState, outcome.players, 2);
    expect(s).toMatchObject({
      phase: 'endgame',
      endgameColorIdx: 5,
      respotPlayers: [0, 2],
      currentIndex: 2
    });
    expect(s.players.every((p) => p.currentBreak === 0)).toBe(true);
    expect(s.history).toHaveLength(newState.history.length);
    expect(maxPointsRemaining(s)).toBe(7);
    expect(getMinFault(s)).toBe(7);
  });

  it('respotBlack : le premier joueur est tiré au sort parmi les joueurs à égalité', () => {
    const { newState, outcome } = tiedFrame();
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    expect(respotBlack(newState, outcome.players).currentIndex).toBe(2);
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    expect(respotBlack(newState, outcome.players).currentIndex).toBe(0);
  });

  it('noire remise : la main tourne entre les seuls joueurs à égalité', () => {
    const { newState, outcome } = tiedFrame();
    let s = respotBlack(newState, outcome.players, 0);
    s = endTurn(s);
    expect(s.currentIndex).toBe(2);
    expect(s.phase).toBe('endgame');
    s = endTurn(s);
    expect(s.currentIndex).toBe(0);
  });

  it('noire remise empochée : victoire', () => {
    const { newState, outcome } = tiedFrame();
    const r = pocketBall(respotBlack(newState, outcome.players, 2), 'black');
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner).toMatchObject({ name: 'C', score: 47 });
  });

  it('faute sur la noire remise : fin de frame, points aux seuls autres joueurs à égalité', () => {
    const { newState, outcome } = tiedFrame();
    const s = respotBlack(newState, outcome.players, 2);
    const r = applyFaultRespot(s, 7);
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner.name).toBe('A');
    expect(r.newState.players.map((p) => p.score)).toEqual([47, 20, 40]);
    expect(undo(r.newState)).toMatchObject({ respotPlayers: [0, 2], currentIndex: 2 });
  });

  it('faute sur la noire remise à trois : nouvelle égalité entre les deux autres', () => {
    let s = start('simple', 3);
    s = {
      ...s,
      players: s.players.map((p) => ({ ...p, score: 30 })),
      phase: 'endgame',
      redsRemaining: 0,
      endgameColorIdx: 5
    };
    s = respotBlack(s, [0, 1, 2], 0);
    expect(applyFaultRespot(s, 7).outcome).toEqual({ kind: 'tie', players: [1, 2], score: 37 });
  });

  it('undo après la remise de la noire : revient avant le coup qui a fini la frame', () => {
    const { newState, outcome } = tiedFrame();
    const s = undo(respotBlack(newState, outcome.players, 0));
    expect(s).toMatchObject({ respotPlayers: null, currentIndex: 2, endgameColorIdx: 5 });
    expect(s.players[2].score).toBe(33);
  });

  it('respotPlayers est null au départ', () => {
    expect(start().respotPlayers).toBe(null);
  });
});

describe('en équipes', () => {
  const TEAMS = [
    { label: 'A', players: ['Alice', 'Chloé'] },
    { label: 'B', players: ['Bob', 'Dan'] }
  ];
  const names = (st, idx) => idx.map((i) => st.players[i].name);
  const who = (st) => st.players[st.currentIndex].name;

  it('les équipes alternent : A1, B1, A2, B2', () => {
    let st = snooker.createTeamState(TEAMS, 'simple');
    const order = [who(st)];
    for (let k = 0; k < 4; k++) {
      st = snooker.endTurn(st);
      order.push(who(st));
    }
    expect(order).toEqual(['Alice', 'Bob', 'Chloé', 'Dan', 'Alice']);
  });

  it('l’équipe B peut casser ; à 2 contre 1, le joueur seul repasse à chaque tour', () => {
    const st = snooker.createTeamState(
      [
        { label: 'A', players: ['Alice', 'Chloé'] },
        { label: 'B', players: ['Bob'] }
      ],
      'simple',
      false,
      { starterTeam: 1 }
    );
    expect(names(st, st.rotation)).toEqual(['Bob', 'Alice', 'Bob', 'Chloé']);
    expect(who(st)).toBe('Bob');
  });

  it('score d’équipe : points des joueurs, et une faute profite à l’équipe adverse', () => {
    let st = snooker.createTeamState(TEAMS, 'simple');
    st = snooker.pocketBall(st, 'red').newState;
    st = snooker.pocketBall(st, 'black').newState;
    st = snooker.applyFaultSimple(st, 4).newState; // Alice fait faute
    expect(snooker.teamScore(st, 0)).toBe(8);
    expect(snooker.teamScore(st, 1)).toBe(4);
    // les points de faute ne sont à aucun joueur
    expect(st.players.map((p) => p.score)).toEqual([8, 0, 0, 0]);
    expect(who(st)).toBe('Bob');
    expect(snooker.currentTeam(st)).toBe(1);
  });

  it('mode expert : « prendre les points » passe à l’équipe adverse, « rejouer » garde le fautif', () => {
    let st = snooker.createTeamState(TEAMS, 'expert');
    const take = snooker.applyFaultExpert(st, 5, 'take').newState;
    expect(snooker.teamScore(take, 1)).toBe(5);
    expect(who(take)).toBe('Bob');
    const replay = snooker.applyFaultExpert(st, 5, 'replayOrigin').newState;
    expect(snooker.teamScore(replay, 1)).toBe(5);
    expect(who(replay)).toBe('Alice');
  });

  it('fin de frame : victoire d’une équipe, ou égalité entre les équipes', () => {
    const endgame = (st) => ({ ...st, redsRemaining: 0, phase: 'endgame', endgameColorIdx: 5 });
    let st = endgame(snooker.createTeamState(TEAMS, 'simple'));
    expect(snooker.pocketBall(st, 'black').outcome).toEqual({ kind: 'teamWin', winner: 0 });

    st = { ...st, teams: st.teams.map((tm, t) => ({ ...tm, fouls: t === 1 ? 7 : 0 })) };
    const { outcome } = snooker.pocketBall(st, 'black');
    expect(outcome).toMatchObject({ kind: 'tie', score: 7 });
  });

  it('noire remise en jeu : la rotation continue, une faute donne la frame à l’équipe adverse', () => {
    let st = snooker.createTeamState(TEAMS, 'simple');
    st = snooker.respotBlack(st, [0, 1, 2, 3], null, () => 0.9); // 2e joueur suivant : Chloé
    expect(who(st)).toBe('Chloé');
    st = snooker.endTurn(st);
    expect(who(st)).toBe('Dan');
    const { newState, outcome } = snooker.applyFaultRespot(st, 7);
    expect(snooker.teamScore(newState, 0)).toBe(7);
    expect(outcome).toEqual({ kind: 'teamWin', winner: 0 });
  });

  it('annuler remet les points de faute et le tour', () => {
    let st = snooker.createTeamState(TEAMS, 'simple');
    st = snooker.endTurn(st);
    const after = snooker.applyFaultSimple(st, 4).newState;
    const back = snooker.undo(after);
    expect(snooker.teamScore(back, 0)).toBe(0);
    expect(back.turn).toBe(1);
    expect(who(back)).toBe('Bob');
  });
});
