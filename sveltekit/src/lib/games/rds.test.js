import { describe, it, expect } from 'vitest';
import {
  SHAPES,
  LEVELS,
  MIN_LEVEL,
  MAX_LEVEL,
  getLevel,
  buildRestrictionKeys,
  evaluateAttempts,
} from './rds.js';

const keys = lvl => buildRestrictionKeys(getLevel(lvl)).map(k => k.key);

describe('rds — niveaux', () => {
  it('16 niveaux numérotés, cohérents avec leur forme', () => {
    expect(MIN_LEVEL).toBe(1);
    expect(MAX_LEVEL).toBe(16);
    LEVELS.forEach((l, i) => {
      expect(l.level).toBe(i + 1);
      expect(SHAPES[l.shape].slotCount).toBe(l.ballCount);
      for (const slot of Object.keys(l.special)) {
        expect(Number(slot)).toBeLessThan(l.ballCount);
      }
    });
  });

  it('getLevel borne à [1, 16]', () => {
    expect(getLevel(0).level).toBe(1);
    expect(getLevel(-5).level).toBe(1);
    expect(getLevel(7).level).toBe(7);
    expect(getLevel(99).level).toBe(16);
  });
});

describe('rds — restrictions', () => {
  it.each([
    [1,  ['rds.rule.noCueBall', 'rds.rule.anyOrder']],
    [2,  ['rds.rule.bihEveryShot', 'rds.rule.anyOrder']],
    [3,  ['rds.rule.bihExtra', 'rds.rule.anyOrder']],
    [6,  ['rds.rule.bihExtra', 'rds.rule.eightBallGroups']],
    [10, ['rds.rule.bihBreakOnly', 'rds.rule.inOrder']],
    [11, ['rds.rule.bihBreakOnly', 'rds.rule.anyOrder']],
    [13, ['rds.rule.bihBreakOnly', 'rds.rule.eightBallGroups', 'rds.rule.remainingInOrder']],
    [14, ['rds.rule.bihBreakOnly', 'rds.rule.nineBallRules']],
    [16, ['rds.rule.bihBreakOnly', 'rds.rule.inOrder']],
  ])('niveau %i', (lvl, expected) => {
    expect(keys(lvl)).toEqual(expected);
  });

  it('bihExtra porte le nombre de billes en main', () => {
    expect(buildRestrictionKeys(getLevel(4))[0]).toEqual({ key: 'rds.rule.bihExtra', values: { count: 2 } });
  });
});

describe('rds — evaluateAttempts', () => {
  it.each([
    [[],                    { successes: 0, decided: false, canFinishEarly: false, outcome: null }],
    [[true],                { successes: 1, decided: false, canFinishEarly: false, outcome: null }],
    [[false, false],        { successes: 0, decided: false, canFinishEarly: false, outcome: null }],
    [[true, false],         { successes: 1, decided: false, canFinishEarly: false, outcome: null }],
    [[true, true],          { successes: 2, decided: true,  canFinishEarly: true,  outcome: 'levelUp' }],
    [[true, true, true],    { successes: 3, decided: true,  canFinishEarly: false, outcome: 'levelUp' }],
    [[true, false, true],   { successes: 2, decided: true,  canFinishEarly: false, outcome: 'levelUp' }],
    [[false, true, false],  { successes: 1, decided: true,  canFinishEarly: false, outcome: 'stay' }],
    [[false, false, false], { successes: 0, decided: true,  canFinishEarly: false, outcome: 'levelDown' }],
  ])('%j', (attempts, expected) => {
    expect(evaluateAttempts(attempts)).toEqual(expected);
  });
});
