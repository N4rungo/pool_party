import { describe, it, expect } from 'vitest';
import { GEM_PAIRS, drawGemPair, gemLabels, isTeamLabel } from './teamNames.js';
import fr from '../i18n/fr.json';
import en from '../i18n/en.json';

const tr = (dict) => (key) => key.split('.').reduce((o, k) => o?.[k], dict) ?? key;

describe('noms d’équipe', () => {
  it('jamais le même duo deux fois de suite', () => {
    let prev = drawGemPair(() => 0);
    for (const r of [0, 0.3, 0.3, 0.99, 0.99, 0, 0.5]) {
      const i = drawGemPair(() => r);
      expect(i).not.toBe(prev);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(GEM_PAIRS.length);
      prev = i;
    }
  });

  it('chaque pierre est traduite, en noms courts', () => {
    for (const dict of [fr, en]) {
      GEM_PAIRS.forEach((_, i) => {
        const { a, b } = gemLabels(tr(dict), i);
        for (const n of [a, b]) {
          expect(n).not.toMatch(/^teams\./);
          expect(n.length).toBeLessThanOrEqual(10);
        }
      });
    }
  });

  it('reconnaît les noms d’équipe, anciens compris', () => {
    const t = tr(fr);
    expect(isTeamLabel(t, 'Saphir')).toBe(true);
    expect(isTeamLabel(t, 'Équipe A')).toBe(true);
    expect(isTeamLabel(t, 'Alice')).toBe(false);
  });
});
