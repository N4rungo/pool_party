// Annulation, dans chaque jeu : jouer un coup puis l'annuler redonne
// exactement l'état d'avant, y compris quand la partie a été sauvegardée
// entre les deux (relance de l'appli).
import { describe, it, expect } from 'vitest';
import { UNDO_DEPTH, pushHistory, undoable } from './undo.js';
import * as carom from './carom.js';
import * as casin from './casin.js';
import * as chicago from './chicago.js';
import * as cutthroat from './cutthroat.js';
import * as fiveball from './fiveball.js';
import * as killer from './killer.js';
import * as nineball from './nineball.js';
import * as pool from './pool.js';
import * as snooker from './snooker.js';
import * as straightpool from './straightpool.js';

// Comme la sauvegarde de partie (stores/savedGame.js) : les Set passent en JSON.
const replacer = (_k, v) => (v instanceof Set ? { __set: [...v] } : v);
const reviver = (_k, v) =>
  v && typeof v === 'object' && Array.isArray(v.__set) ? new Set(v.__set) : v;
const saveAndReload = (s) => JSON.parse(JSON.stringify(s, replacer), reviver);

/** @param {number} n @returns {any[]} */
const names = (n) =>
  Array.from({ length: n }, (_, i) => ({ name: `J${i + 1}`, target: 20, lives: 3 }));
const teams = [
  { label: 'A', players: [{ name: 'a1', profileId: null }] },
  { label: 'B', players: [{ name: 'b1', profileId: null }] }
];

/** [jeu, module, état de départ, un coup] */
/** @type {Array<[string, any, () => any, (s: any) => any]>} */
const GAMES = [
  ['carom', carom, () => carom.createInitialState(names(3)), (s) => carom.incBreak(s).newState],
  [
    'carom (passe)',
    carom,
    () => carom.incBreak(carom.createInitialState(names(3))).newState,
    carom.passTurn
  ],
  [
    'straightpool',
    straightpool,
    () => straightpool.createInitialState(names(3)),
    (s) => straightpool.incBreak(s).newState
  ],
  [
    'casin',
    casin,
    () => casin.createInitialState(names(3)),
    (s) => casin.doAction(s, 'libre').newState
  ],
  [
    'chicago',
    chicago,
    () => chicago.pocketBall(chicago.createInitialState(['A', 'B']), 3).newState,
    chicago.endTurn
  ],
  [
    'chicago (faute)',
    chicago,
    () => chicago.createInitialState(['A', 'B'], { foulRule: 'lost' }),
    (s) => chicago.foulLost(s, [2, 5]).newState
  ],
  [
    'cutthroat',
    cutthroat,
    () => cutthroat.createInitialState(names(3)),
    (s) => cutthroat.pocketBall(s, 1).newState
  ],
  [
    'fiveball',
    fiveball,
    () => fiveball.createInitialState(names(3)),
    (s) =>
      fiveball.validateTurn(fiveball.toggleBall(fiveball.toggleBall(s, 'blue'), 'green')).newState
  ],
  [
    'killer',
    killer,
    () => killer.createInitialState(names(3), 'random'),
    (s) => killer.doAction(s, 'miss').newState
  ],
  [
    'nineball',
    nineball,
    () => nineball.createInitialState(names(3), 'alternate', 0),
    (s) => nineball.declareWinner(s, 1).newState
  ],
  [
    'pool',
    pool,
    () => pool.createInitialState(teams, 'winner', 0),
    (s) => pool.declareWinner(s, 1).newState
  ],
  [
    'snooker',
    snooker,
    () => snooker.createInitialState(names(3), 'simple'),
    (s) => snooker.pocketBall(s, 'red').newState
  ],
  [
    'snooker (fin de tour)',
    snooker,
    () => snooker.pocketBall(snooker.createInitialState(names(3), 'simple'), 'red').newState,
    snooker.endTurn
  ]
];

const withoutHistory = ({ history: _h, ...rest }) => rest;

describe.each(GAMES)('%s', (_id, game, start, play) => {
  it('jouer puis annuler redonne l’état d’avant', () => {
    const s0 = start();
    const s1 = play(s0);
    expect(s1.history).toHaveLength(s0.history.length + 1);
    expect(withoutHistory(s1)).not.toEqual(withoutHistory(s0));
    const back = game.undo(s1);
    expect(withoutHistory(back)).toEqual(withoutHistory(s0));
    expect(back.history).toEqual(s0.history);
  });

  it('même après sauvegarde et reprise de la partie', () => {
    const s0 = start();
    const back = game.undo(saveAndReload(play(s0)));
    expect(withoutHistory(back)).toEqual(withoutHistory(saveAndReload(s0)));
  });

  it('annuler sans historique ne change rien', () => {
    const s0 = { ...start(), history: [] };
    expect(game.undo(s0)).toBe(s0);
  });

  it('l’annulation ne modifie pas l’état annulé (immuable)', () => {
    const s1 = play(start());
    const frozen = saveAndReload(s1);
    game.undo(s1);
    expect(saveAndReload(s1)).toEqual(frozen);
  });
});

// Avant la 1.6.27, le pool, le 9-ball et le Chicago gardaient des objets
// dans l'historique (les autres jeux, du JSON). Une partie sauvegardée
// avec une ancienne version doit encore pouvoir s'annuler.
describe('instantanés d’anciennes versions', () => {
  it('pool', () => {
    const s = {
      ...pool.createInitialState(teams, 'winner', 1),
      history: [{ breakerTeamIndex: 0 }]
    };
    expect(pool.undo(s)).toMatchObject({ breakerTeamIndex: 0, history: [] });
  });
  it('nineball', () => {
    const s0 = nineball.createInitialState(names(3), 'alternate', 2);
    const s = {
      ...s0,
      breakerIndex: 0,
      history: [{ players: s0.players, breakOrder: 'alternate', breakerIndex: 2 }]
    };
    expect(nineball.undo(s)).toEqual(s0);
  });
  it('chicago, relu depuis une sauvegarde', () => {
    const old = {
      players: [
        { name: 'A', score: 3 },
        { name: 'B', score: 0 }
      ],
      currentIndex: 0,
      pocketedBalls: [3],
      lostBalls: []
    };
    const s = saveAndReload({
      ...chicago.createInitialState(['A', 'B'], { starterIndex: 1 }),
      history: [old]
    });
    const back = chicago.undo(s);
    expect(back.players[0].score).toBe(3);
    expect(back.currentIndex).toBe(0);
    expect(back.pocketedBalls).toEqual(new Set([3]));
    expect(back.lostBalls).toEqual(new Set());
    expect(back.currentBreak).toBe(0); // copie d'avant les breaks
    expect(back.history).toEqual([]);
  });
});

describe('undoable', () => {
  it(`garde les ${UNDO_DEPTH} dernières copies, la plus récente à la fin`, () => {
    let h = [];
    for (let i = 1; i <= UNDO_DEPTH + 3; i++) h = pushHistory(h, i);
    expect(h).toHaveLength(UNDO_DEPTH);
    expect(h.at(-1)).toBe(UNDO_DEPTH + 3);
    expect(h[0]).toBe(4);
  });

  it('copie indépendante : modifier l’état après coup ne change pas la copie', () => {
    const { record, undo } = undoable(['players']);
    const state = { players: [{ name: 'A', score: 1 }], other: 'x', history: [] };
    const next = { ...state, history: record(state) };
    next.players[0].score = 99; // mutation (ce qu'un jeu ne fait pas)
    expect(undo(next)).toEqual({ players: [{ name: 'A', score: 1 }], other: 'x', history: [] });
  });

  it('encode / decode et reset', () => {
    const { record, undo } = undoable([], {
      encode: (s) => ({ balls: [...s.balls] }),
      decode: (c) => ({ balls: new Set(c.balls) }),
      reset: { selected: [] }
    });
    const s0 = { balls: new Set([1]), selected: [2], history: [] };
    const s1 = { ...s0, balls: new Set([1, 3]), history: record(s0) };
    expect(undo(s1)).toEqual({ balls: new Set([1]), selected: [], history: [] });
  });
});
