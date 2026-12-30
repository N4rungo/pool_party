// Cas limites des règles de jeu : de 2 au nombre maximum de joueurs, parties
// jouées jusqu'au bout, noms qui piègent souvent le code.
import { describe, it, expect } from 'vitest';
import { PLAYER_LIMIT } from '#lib/games.js';
import * as cutthroat from './cutthroat.js';
import * as killer from './killer.js';
import * as carom from './carom.js';
import * as straightpool from './straightpool.js';
import * as snooker from './snooker.js';
import * as fiveball from './fiveball.js';
import * as casin from './casin.js';

const COUNTS = Array.from({ length: PLAYER_LIMIT - 1 }, (_, i) => i + 2); // 2 … 15
const NAMES = [
  '__proto__',
  'constructor',
  'toString',
  'hasOwnProperty',
  'valueOf',
  'Émilie 🎱',
  'Marie-Antoinette',
  '李小龙',
  "O'Brien",
  '<b>gras</b>',
  'A',
  '12',
  '0',
  'ÆØÅ',
  'Ñandú'
];
const BALLS = Array.from({ length: 15 }, (_, i) => i + 1);

/** Générateur déterministe (mulberry32), pour des parties reproductibles. */
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Cutthroat de 2 à 15 joueurs', () => {
  it.each(COUNTS)('%i joueurs : chaque bille a un seul propriétaire, ou est retirée', (n) => {
    const d = cutthroat.computeDistribution(n);
    expect(d.groups).toHaveLength(n);
    expect(d.groups.every((g) => g.length === d.perPlayer && d.perPlayer >= 1)).toBe(true);
    const all = [...d.groups.flat(), ...d.removed].sort((a, b) => a - b);
    expect(all).toEqual(BALLS);
    const corners = cutthroat.cornerBalls(d);
    expect(new Set(corners).size).toBe(3);
    expect(corners.every((b) => BALLS.includes(b))).toBe(true);
  });

  it.each(COUNTS)('%i joueurs : partie jouée au hasard jusqu’au bout, un seul vainqueur', (n) => {
    const random = rng(n);
    let s = cutthroat.createInitialState(NAMES.slice(0, n).map((name) => ({ name })));
    const order = BALLS.filter((b) => s.balls[b] === 'in').sort(() => random() - 0.5);
    let outcome;
    for (const b of order) {
      ({ newState: s, outcome } = cutthroat.pocketBall(s, b));
      if (outcome.kind === 'win') break;
    }
    expect(outcome.kind).toBe('win');
    const alive = s.players.filter((p) => !p.eliminated);
    expect(alive).toEqual([outcome.winner]);
    // le vainqueur est le seul à avoir encore des billes sur la table
    s.players.forEach((p, i) =>
      expect(cutthroat.remainingCount(s, i) > 0).toBe(p.name === outcome.winner.name)
    );
  });
});

describe('Killer de 2 à 15 joueurs', () => {
  it.each(COUNTS)('%i joueurs : tout le monde rate, la partie finit avec un vainqueur', (n) => {
    const lives = 3;
    let s = killer.createInitialState(
      NAMES.slice(0, n).map((name) => ({ name, lives })),
      'random'
    );
    expect(s.pool).toHaveLength(3 * n);
    let outcome;
    let turns = 0;
    do {
      ({ newState: s, outcome } = killer.doAction(s, 'miss'));
      turns++;
    } while (outcome.kind !== 'win' && turns < 1000);
    expect(outcome.kind).toBe('win');
    // chaque éliminé a raté `lives` fois, le vainqueur moins : il lui reste des vies
    expect(s.players.filter((p) => p.eliminated)).toHaveLength(n - 1);
    expect(outcome.winner.lives).toBeGreaterThan(0);
    expect(turns).toBe((n - 1) * lives + (lives - outcome.winner.lives));
  });
});

describe.each([
  ['Carambole', carom],
  ['14-1', straightpool]
])('%s à 15 joueurs', (_label, game) => {
  it('chacun passe, le dernier atteint sa cible : il gagne avec son meilleur break', () => {
    const target = 5;
    let s = game.createInitialState(NAMES.map((name) => ({ name, target })));
    for (let i = 0; i < PLAYER_LIMIT - 1; i++) s = game.passTurn(s);
    expect(s.currentIndex).toBe(PLAYER_LIMIT - 1);
    let outcome;
    for (let i = 0; i < target; i++) ({ newState: s, outcome } = game.incBreak(s));
    expect(outcome.kind).toBe('win');
    expect(outcome.winner.name).toBe(NAMES[PLAYER_LIMIT - 1]);
    expect(outcome.winner.bestBreak).toBe(target);
    expect(game.rankedPlayers(s)[0].name).toBe(NAMES[PLAYER_LIMIT - 1]);
  });
});

describe('noms piégés conservés à l’identique dans chaque jeu', () => {
  const players = NAMES.map((name) => ({ name, target: 10, lives: 3 }));
  it.each([
    ['cutthroat', () => cutthroat.createInitialState(players)],
    ['killer', () => killer.createInitialState(players, 'choice')],
    ['carom', () => carom.createInitialState(players)],
    ['straightpool', () => straightpool.createInitialState(players)],
    ['snooker', () => snooker.createInitialState(players, 'simple')],
    ['fiveball', () => fiveball.createInitialState(players)],
    ['casin', () => casin.createInitialState(players)]
  ])('%s', (_id, create) => {
    const s = create();
    expect(s.players.map((p) => p.name)).toEqual(NAMES);
    // l'état se sauvegarde et se relit sans perte (partie en cours)
    expect(JSON.parse(JSON.stringify(s)).players.map((p) => p.name)).toEqual(NAMES);
  });
});
