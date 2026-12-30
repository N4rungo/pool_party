import { describe, it, expect } from 'vitest';
import {
  computeDistribution,
  cornerBalls,
  createInitialState,
  undo,
  pocketBall,
  remainingCount,
  isFaultDisabled,
  faultCandidates,
  applyFault
} from './cutthroat.js';
import { UNDO_DEPTH } from './undo.js';

const setup = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1) }));
const pocket = (s, ...balls) => balls.reduce((st, b) => pocketBall(st, b).newState, s);

describe('cutthroat — répartition des billes', () => {
  it('2 joueurs : la 8 est retirée, 1-7 / 9-15', () => {
    expect(computeDistribution(2)).toEqual({
      perPlayer: 7,
      removed: [8],
      groups: [
        [1, 2, 3, 4, 5, 6, 7],
        [9, 10, 11, 12, 13, 14, 15]
      ]
    });
  });

  it('3 joueurs : 5 billes chacun, rien de retiré', () => {
    expect(computeDistribution(3)).toEqual({
      perPlayer: 5,
      removed: [],
      groups: [
        [1, 2, 3, 4, 5],
        [6, 7, 8, 9, 10],
        [11, 12, 13, 14, 15]
      ]
    });
  });

  it.each([
    [4, 3, [13, 14, 15]],
    [5, 3, []],
    [6, 2, [13, 14, 15]],
    [7, 2, [15]],
    [8, 1, [9, 10, 11, 12, 13, 14, 15]],
    [15, 1, []]
  ])('%i joueurs : %i billes chacun, retirées %j', (n, per, removed) => {
    const d = computeDistribution(n);
    expect(d.perPlayer).toBe(per);
    expect(d.removed).toEqual(removed);
    expect(d.groups).toHaveLength(n);
    expect(d.groups.flat()).toEqual(Array.from({ length: n * per }, (_, i) => i + 1));
  });

  it('cornerBalls : billes retirées d’abord, puis 1re bille des groupes en partant de l’expert', () => {
    expect(cornerBalls(computeDistribution(4))).toEqual([13, 14, 15]);
    expect(cornerBalls(computeDistribution(8))).toEqual([9, 10, 11]);
    expect(cornerBalls(computeDistribution(3))).toEqual([11, 6, 1]);
    expect(cornerBalls(computeDistribution(2))).toEqual([8, 9, 1]);
    expect(cornerBalls(computeDistribution(7))).toEqual([15, 13, 11]);
  });
});

describe('cutthroat — partie', () => {
  it('état initial : toutes les billes distribuées en jeu, 8 absente à 2 joueurs', () => {
    const s = createInitialState(setup(2));
    expect(Object.keys(s.balls)).toHaveLength(14);
    expect(s.balls[8]).toBeUndefined();
    expect(Object.values(s.balls).every((v) => v === 'in')).toBe(true);
    expect(s.players).toEqual([
      { name: 'P1', eliminated: false },
      { name: 'P2', eliminated: false }
    ]);
    expect(s.currentIndex).toBe(0);
  });

  it("nom vide → 'Joueur'", () => {
    expect(createInitialState([{ name: '' }, { name: 'b' }]).players[0].name).toBe('Joueur');
  });

  it('empocher une bille : passe out, continue, le tour ne change pas', () => {
    const s = createInitialState(setup(3));
    const { newState, outcome } = pocketBall(s, 7);
    expect(outcome).toEqual({ kind: 'continue' });
    expect(newState.balls[7]).toBe('out');
    expect(newState.currentIndex).toBe(0);
    expect(remainingCount(newState, 1)).toBe(4);
    expect(newState.history).toHaveLength(1);
  });

  it('bille déjà empochée ou inexistante : noop', () => {
    let s = pocket(createInitialState(setup(2)), 3);
    expect(pocketBall(s, 3)).toEqual({ newState: s, outcome: { kind: 'noop' } });
    expect(pocketBall(s, 8).outcome.kind).toBe('noop');
  });

  it('un joueur sans bille est éliminé ; dernier en lice gagne', () => {
    let s = createInitialState(setup(3));
    s = pocket(s, 1, 2, 3, 4, 5);
    expect(s.players[0].eliminated).toBe(true);
    s = pocket(s, 6, 7, 8, 9);
    const { newState, outcome } = pocketBall(s, 10);
    expect(outcome.kind).toBe('win');
    expect(outcome.winner.name).toBe('P3');
    expect(newState.players.map((p) => p.eliminated)).toEqual([true, true, false]);
  });
});

describe('cutthroat — fautes', () => {
  it('faultCandidates : adversaires avec billes empochées, en partant du suivant du fautif', () => {
    let s = createInitialState(setup(4)); // groupes 1-3, 4-6, 7-9, 10-12
    s = pocket(s, 1, 2, 8, 11);
    expect(faultCandidates(s, 2)).toEqual([
      { playerIdx: 3, pocketed: [11] },
      { playerIdx: 0, pocketed: [1, 2] }
    ]);
    expect(faultCandidates(s, 0)).toEqual([
      { playerIdx: 2, pocketed: [8] },
      { playerIdx: 3, pocketed: [11] }
    ]);
  });

  it('applyFault : remet en jeu les billes choisies et ressuscite un éliminé', () => {
    let s = createInitialState(setup(3));
    s = pocket(s, 1, 2, 3, 4, 5, 6);
    expect(s.players[0].eliminated).toBe(true);
    const { newState, returns } = applyFault(s, [
      { playerIdx: 0, ball: 4 },
      { playerIdx: 1, ball: 6 }
    ]);
    expect(returns).toEqual([
      { playerIdx: 0, ball: 4 },
      { playerIdx: 1, ball: 6 }
    ]);
    expect(newState.balls[4]).toBe('in');
    expect(newState.balls[6]).toBe('in');
    expect(newState.players[0].eliminated).toBe(false);
    expect(newState.currentIndex).toBe(0);
    expect(newState.history).toHaveLength(s.history.length + 1);
  });

  it('applyFault sans sélection : historique poussé quand même', () => {
    const s = createInitialState(setup(3));
    const { newState, returns } = applyFault(s, []);
    expect(returns).toEqual([]);
    expect(newState.history).toHaveLength(1);
  });

  it('isFaultDisabled : vrai quand tous les joueurs en lice n’ont plus qu’une bille (≤ 5 joueurs)', () => {
    let s = createInitialState(setup(3));
    expect(isFaultDisabled(s)).toBe(false);
    s = pocket(s, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14);
    expect(isFaultDisabled(s)).toBe(true);
    // un éliminé ne compte pas
    s = pocket(createInitialState(setup(3)), 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14);
    expect(isFaultDisabled(s)).toBe(true);
  });

  it('isFaultDisabled : jamais au-delà de 5 joueurs', () => {
    const s = createInitialState(setup(6)); // 2 billes chacun
    const one = pocket(s, 1, 3, 5, 7, 9, 11);
    expect(isFaultDisabled(one)).toBe(false);
    const five = pocket(createInitialState(setup(5)), 1, 2, 4, 5, 7, 8, 10, 11, 13, 14);
    expect(isFaultDisabled(five)).toBe(true);
  });
});

describe('cutthroat — undo', () => {
  it('annule empochage et faute', () => {
    const s0 = createInitialState(setup(3));
    let s = pocket(s0, 2);
    s = applyFault(s, [{ playerIdx: 0, ball: 2 }]).newState;
    s = undo(s);
    expect(s.balls[2]).toBe('out');
    s = undo(s);
    expect(s.balls).toEqual(s0.balls);
    expect(s.history).toEqual([]);
    expect(undo(s)).toBe(s);
  });

  it(`historique limité à ${UNDO_DEPTH}`, () => {
    const s = pocket(createInitialState(setup(15)), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });
});
