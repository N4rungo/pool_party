import { describe, it, expect } from 'vitest';
import { ballLayout, zoomLayout, rangeOf, BALL_GAP } from './cutthroatLayout.js';

/** Nombre de billes sur la première ligne, pour une rangée de largeur fixée. */
const perRow = ({ size, rowWidth }) => Math.floor((rowWidth + BALL_GAP) / (size + 4 + BALL_GAP));

describe('ballLayout', () => {
  it('2 joueurs sur un petit écran : 7 billes en 4 + 3, pas 6 + 1', () => {
    const l = ballLayout(7, 328, false);
    expect(perRow(l)).toBe(4);
    expect(l.size).toBeGreaterThanOrEqual(40);
  });

  it('2 joueurs sur un grand écran : une seule ligne', () => {
    const l = ballLayout(7, 400, false);
    expect(perRow(l)).toBe(7);
    expect(l.size).toBeGreaterThanOrEqual(40);
  });

  it('3 joueurs : 5 billes sur une ligne, au plus 48 px', () => {
    for (const w of [288, 328, 380, 448]) {
      const l = ballLayout(5, w, false);
      expect(perRow(l), `${w}px`).toBe(5);
      expect(l.size).toBeLessThanOrEqual(48);
    }
  });

  it('la rangée tient toujours dans la carte', () => {
    for (const per of [5, 7])
      for (const w of [288, 328, 380, 448])
        expect(ballLayout(per, w, false).rowWidth).toBeLessThanOrEqual(w - 28);
  });

  it('4 joueurs et plus, et tablette : tailles fixes, billes sur la ligne du nom', () => {
    expect(ballLayout(3, 380, false)).toEqual({ size: 40, rowWidth: null });
    expect(ballLayout(1, 380, false)).toEqual({ size: 38, rowWidth: null });
    expect(ballLayout(7, 900, true).rowWidth).toBeNull();
  });
});

describe('zoomLayout', () => {
  it('7 billes en 4 + 3, même sur un petit écran ; au plus 72 px', () => {
    for (const w of [240, 280, 340]) {
      const l = zoomLayout(7, w);
      expect(l.rowWidth, `${w}px`).toBeLessThanOrEqual(w);
      expect(Math.floor((l.rowWidth + 12) / (l.size + 4 + 12))).toBe(4);
    }
    expect(zoomLayout(3, 340).size).toBe(72);
  });
});

describe('rangeOf', () => {
  it('plage ou numéro seul', () => {
    expect(rangeOf([1, 2, 3, 4, 5])).toBe('1–5');
    expect(rangeOf([7])).toBe('7');
  });
});
