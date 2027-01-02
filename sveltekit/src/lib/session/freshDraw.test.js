import { describe, it, expect, beforeEach } from 'vitest';
import { freshDraw, freshShuffle, freshIndex, resetFreshDraws } from './freshDraw.js';
import { shuffledTeams, sameSplit } from './teams.js';

beforeEach(resetFreshDraws);

describe('tirages jamais identiques deux fois de suite', () => {
  it('ordre de jeu : différent du précédent avec les mêmes joueurs', () => {
    const fixed = (l) => [...l]; // un « hasard » qui redonnerait toujours le même ordre
    const first = freshShuffle(['A', 'B', 'C'], fixed);
    const second = freshShuffle(['A', 'B', 'C'], fixed);
    expect(second).not.toEqual(first);
    // d'autres joueurs : autre tirage, pas concerné
    expect(freshShuffle(['A', 'B', 'D'], fixed)).toEqual(['A', 'B', 'D']);
  });

  it('à 2 joueurs, le premier change à chaque tirage', () => {
    let prev = freshShuffle([{ name: 'A' }, { name: 'B' }]);
    for (let k = 0; k < 20; k++) {
      const next = freshShuffle([{ name: 'A' }, { name: 'B' }]);
      expect(next[0].name).not.toBe(prev[0].name);
      prev = next;
    }
  });

  it('casseur : jamais deux fois le même', () => {
    let prev = freshIndex('breaker', 3, () => 0);
    for (const r of [0, 0, 0.5, 0.5, 0.9]) {
      const i = freshIndex('breaker', 3, () => r);
      expect(i).not.toBe(prev);
      prev = i;
    }
  });

  it('un seul résultat possible : on le garde', () => {
    expect(freshDraw('x', () => 1)).toBe(1);
    expect(freshDraw('x', () => 1)).toBe(1);
  });
});

describe('équipes au hasard', () => {
  it('même répartition si on échange seulement A et B', () => {
    expect(sameSplit([0, 1, 0, 1], [1, 0, 1, 0])).toBe(true);
    expect(sameSplit([0, 1, 0, 1], [0, 0, 1, 1])).toBe(false);
  });

  it('jamais la répartition affichée', () => {
    let current = [0, 1, 0, 1];
    for (let k = 0; k < 30; k++) {
      const next = shuffledTeams(4, Math.random, current);
      expect(sameSplit(next, current)).toBe(false);
      current = next;
    }
    // même avec un hasard qui redonnerait toujours la même
    const stuck = shuffledTeams(4, () => 0.99, [1, 1, 0, 0]);
    const again = shuffledTeams(4, () => 0.99, stuck);
    expect(sameSplit(again, stuck)).toBe(false);
  });
});
