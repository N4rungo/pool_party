// 14-1 continu et carambole partagent la même mécanique de breaks.
import { describe, it, expect } from 'vitest';
import * as straightpool from './straightpool.js';
import * as carom from './carom.js';

const setup = (t1 = 3, t2 = 3) => [
  { name: 'A', target: t1 },
  { name: 'B', target: t2 }
];

describe.each([
  ['straightpool', straightpool],
  ['carom', carom]
])('%s — mécanique de breaks', (_name, game) => {
  const inc = (s, n) => {
    for (let i = 0; i < n; i++) s = game.incBreak(s).newState;
    return s;
  };

  it('état initial', () => {
    expect(game.createInitialState(setup(50, 30))).toEqual({
      players: [
        { name: 'A', target: 50, score: 0, bestBreak: 0 },
        { name: 'B', target: 30, score: 0, bestBreak: 0 }
      ],
      currentIndex: 0,
      currentBreak: 0,
      history: []
    });
    expect(game.createInitialState([{ name: '', target: 5 }]).players[0].name).toBe('Joueur');
  });

  it('incBreak : +1 score et break, même joueur', () => {
    const { newState, outcome } = game.incBreak(game.createInitialState(setup(10)));
    expect(outcome).toEqual({ kind: 'continue' });
    expect(newState).toMatchObject({ currentBreak: 1, currentIndex: 0 });
    expect(newState.players[0].score).toBe(1);
    expect(newState.players[0].bestBreak).toBe(0); // validé seulement en fin de break
  });

  it('victoire à la cible (cible propre à chaque joueur), break final validé', () => {
    let s = game.createInitialState(setup(10, 2));
    s = game.passTurn(inc(s, 1));
    s = game.incBreak(s).newState;
    const { newState, outcome } = game.incBreak(s);
    expect(outcome.kind).toBe('win');
    expect(outcome.winner).toMatchObject({ name: 'B', score: 2, bestBreak: 2 });
    expect(newState.currentBreak).toBe(0);
  });

  it('decBreak : correction −1 sans historique, refusée à break 0', () => {
    let s = inc(game.createInitialState(setup(10)), 2);
    const d = game.decBreak(s);
    expect(d).toMatchObject({ currentBreak: 1 });
    expect(d.players[0].score).toBe(1);
    expect(d.history).toHaveLength(s.history.length);
    const zero = game.createInitialState(setup());
    expect(game.decBreak(zero)).toBe(zero);
  });

  it('passTurn : valide le meilleur break, remet le break à 0, joueur suivant (circulaire)', () => {
    let s = inc(game.createInitialState(setup(10, 10)), 3);
    s = game.passTurn(s);
    expect(s).toMatchObject({ currentIndex: 1, currentBreak: 0 });
    expect(s.players[0].bestBreak).toBe(3);
    s = game.passTurn(s);
    expect(s.currentIndex).toBe(0);
    s = game.passTurn(inc(s, 1));
    expect(s.players[0].bestBreak).toBe(3);
  });

  it('undo restaure l’état et vide l’historique', () => {
    const s0 = game.createInitialState(setup(10));
    let s = game.passTurn(inc(s0, 2));
    s = game.undo(game.undo(game.undo(s)));
    expect(s).toEqual(s0);
    expect(game.undo(s)).toBe(s);
  });

  it('historique limité à 10', () => {
    const s = inc(game.createInitialState(setup(100)), 15);
    expect(s.history).toHaveLength(10);
  });

  it('rankedPlayers', () => {
    let s = game.createInitialState([
      { name: 'A', target: 9 },
      { name: 'B', target: 9 },
      { name: 'C', target: 9 }
    ]);
    s = game.passTurn(inc(s, 1));
    s = game.passTurn(inc(s, 3));
    expect(game.rankedPlayers(s).map((p) => p.name)).toEqual(['B', 'A', 'C']);
  });
});

describe('straightpool — faute', () => {
  const { createInitialState, incBreak, fault, undo } = straightpool;

  it('−1 point, main au suivant, meilleur break validé sur (break − 1)', () => {
    let s = createInitialState(setup(50));
    for (let i = 0; i < 4; i++) s = incBreak(s).newState;
    s = fault(s);
    expect(s).toMatchObject({ currentIndex: 1, currentBreak: 0 });
    expect(s.players[0]).toMatchObject({ score: 3, bestBreak: 3 });
    expect(s.history).toHaveLength(5);
    expect(undo(s).players[0].score).toBe(4);
  });

  it('le score ne descend pas sous 0', () => {
    const s = fault(createInitialState(setup()));
    expect(s.players[0]).toMatchObject({ score: 0, bestBreak: 0 });
  });
});
