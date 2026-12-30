import { UNDO_DEPTH } from './undo.js';
import { describe, it, expect, vi } from 'vitest';
import * as nineball from './nineball.js';
import * as tenball from './tenball.js';

const players = ['A', 'B', 'C'].map((name) => ({ name, profileId: null }));

describe.each([
  ['nineball', nineball],
  ['tenball', tenball]
])('%s (individuel)', (_name, game) => {
  it('casseur initial imposé ou tiré au sort', () => {
    expect(game.createInitialState(players, 'winner', 2).breakerIndex).toBe(2);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(game.createInitialState(players, 'winner').breakerIndex).toBe(1);
    const s = game.createInitialState(players, 'alternate', 0);
    expect(s).toEqual({ players, breakOrder: 'alternate', breakerIndex: 0, history: [] });
  });

  it("casse au vainqueur ('winner')", () => {
    const s = game.createInitialState(players, 'winner', 0);
    const { newState, outcome } = game.declareWinner(s, 2);
    expect(newState.breakerIndex).toBe(2);
    expect(outcome).toEqual({ kind: 'win', winnerIndex: 2, winner: players[2] });
  });

  it("casse tournante ('alternate')", () => {
    let s = game.createInitialState(players, 'alternate', 1);
    s = game.declareWinner(s, 0).newState;
    expect(s.breakerIndex).toBe(2);
    s = game.declareWinner(s, 0).newState;
    expect(s.breakerIndex).toBe(0);
  });

  it(`undo et historique limité à ${UNDO_DEPTH}`, () => {
    let s = game.createInitialState(players, 'alternate', 0);
    s = game.declareWinner(s, 1).newState;
    s = game.undo(s);
    expect(s).toEqual({ players, breakOrder: 'alternate', breakerIndex: 0, history: [] });
    expect(game.undo(s)).toBe(s);
    for (let i = 0; i < UNDO_DEPTH + 3; i++) s = game.declareWinner(s, 1).newState;
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });
});
