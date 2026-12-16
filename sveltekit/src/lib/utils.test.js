import { describe, it, expect, vi } from 'vitest';
import { shuffle } from './utils.js';

describe('shuffle', () => {
  it('renvoie une permutation sans modifier l’original', () => {
    const arr = [1, 2, 3, 4, 5];
    const r = shuffle(arr);
    expect(arr).toEqual([1, 2, 3, 4, 5]);
    expect(r).not.toBe(arr);
    expect([...r].sort()).toEqual(arr);
  });

  it('Fisher-Yates : déterministe pour un aléa donné', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(shuffle([1, 2, 3, 4])).toEqual([2, 3, 4, 1]);
  });

  it('tableau vide', () => {
    expect(shuffle([])).toEqual([]);
  });
});
