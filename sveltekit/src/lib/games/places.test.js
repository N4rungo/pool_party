import { describe, it, expect } from 'vitest';
import {
  nextActive,
  remainingCount,
  finishPlayer,
  placesOf,
  ranking,
  medal,
  nextPlace,
  arrival
} from './places.js';

const players = (...places) => places.map((place, i) => ({ name: 'ABCD'[i], score: i, place }));

describe('places d’arrivée', () => {
  it('nextActive saute les joueurs arrivés', () => {
    const ps = players(undefined, 1, undefined, undefined);
    expect(nextActive(ps, 0)).toBe(2);
    expect(nextActive(ps, 3)).toBe(0);
    expect(nextActive(players(undefined, undefined), 1)).toBe(0);
    // seul en jeu : reste sur lui-même
    expect(nextActive(players(undefined, 1, 2), 0)).toBe(0);
  });

  it('finishPlayer : place suivante, tour au suivant en jeu, historique vidé', () => {
    const s = {
      players: players(undefined, undefined, undefined, undefined),
      currentIndex: 1,
      history: ['x'],
      currentBreak: 5
    };
    const a = finishPlayer(s, 1, { currentBreak: 0 });
    expect(a.players.map((p) => p.place)).toEqual([undefined, 1, undefined, undefined]);
    expect(a.currentIndex).toBe(2);
    expect(a.history).toEqual([]);
    expect(a.currentBreak).toBe(0);
    expect(remainingCount(a.players)).toBe(3);
    expect(nextPlace(a.players)).toBe(2);

    const b = finishPlayer(a, 3);
    expect(b.players.map((p) => p.place)).toEqual([undefined, 1, undefined, 2]);
    expect(b.currentIndex).toBe(0);

    // 3e arrivé : le dernier en jeu prend la 4e place
    const c = finishPlayer(b, 2);
    expect(c.players.map((p) => p.place)).toEqual([4, 1, 3, 2]);
    expect(placesOf(c.players)).toEqual(['B', 'D', 'C', 'A']);
  });

  it('ranking : les arrivés par place, puis les autres par score', () => {
    const ps = players(undefined, 1, undefined, 2);
    const byScore = (a, b) => b.score - a.score;
    expect(ranking(ps, byScore).map((p) => p.name)).toEqual(['B', 'D', 'C', 'A']);
    expect(placesOf(ps)).toEqual(['B', 'D']);
  });

  it('médailles', () => {
    expect([1, 2, 3, 4, 9].map(medal)).toEqual(['🥇', '🥈', '🥉', '🏅', '🏅']);
  });
});

describe('arrival', () => {
  const st = (n, ...places) => ({
    players: Array.from({ length: n }, (_, i) => ({ name: 'ABCD'[i], place: places[i] })),
    currentIndex: 0,
    history: ['x']
  });
  it('1er à 3 joueurs : on peut continuer pour la 2e place', () => {
    const a = arrival(st(3));
    expect(a).toMatchObject({ place: 1, places: ['A'], continuePlace: 2 });
  });
  it('1er à 2 joueurs : l’autre est 2e, rien à continuer', () => {
    expect(arrival(st(2))).toMatchObject({ place: 1, places: ['A', 'B'], continuePlace: 0 });
  });
  it('avant-dernière arrivée : le dernier prend la dernière place', () => {
    const a = arrival({ ...st(3, undefined, 1), currentIndex: 0 });
    expect(a).toMatchObject({ place: 2, places: ['B', 'A', 'C'], continuePlace: 0 });
  });
  it('ne touche pas l’état', () => {
    const s = st(3);
    arrival(s);
    expect(s.history).toEqual(['x']);
    expect(s.players[0].place).toBeUndefined();
  });
});
