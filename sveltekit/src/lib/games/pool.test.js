import { describe, it, expect, vi } from 'vitest';
import * as pool from './pool.js';
import { UNDO_DEPTH } from './undo.js';
import * as blackball from './blackball.js';

const teams = [
  { label: 'A', players: [{ name: 'a1', profileId: null }] },
  { label: 'B', players: [{ name: 'b1', profileId: 'x' }] }
];

describe.each([
  ['pool', pool],
  ['blackball', blackball]
])('%s (équipes)', (_name, game) => {
  it('casseur initial imposé ou tiré au sort', () => {
    expect(game.createInitialState(teams, 'winner', 1).breakerTeamIndex).toBe(1);
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    expect(game.createInitialState(teams, 'winner').breakerTeamIndex).toBe(0);
    vi.spyOn(Math, 'random').mockReturnValue(0.7);
    expect(game.createInitialState(teams, 'winner').breakerTeamIndex).toBe(1);
  });

  it("casse au vainqueur ('winner')", () => {
    const s = game.createInitialState(teams, 'winner', 0);
    const { newState, outcome } = game.declareWinner(s, 1);
    expect(newState.breakerTeamIndex).toBe(1);
    expect(outcome).toEqual({ kind: 'win', winnerTeamIndex: 1, winnerTeam: teams[1] });
    expect(game.declareWinner(newState, 1).newState.breakerTeamIndex).toBe(1);
  });

  it("casse alternée ('alternate'), quel que soit le vainqueur", () => {
    let s = game.createInitialState(teams, 'alternate', 0);
    s = game.declareWinner(s, 0).newState;
    expect(s.breakerTeamIndex).toBe(1);
    s = game.declareWinner(s, 0).newState;
    expect(s.breakerTeamIndex).toBe(0);
  });

  it('undo et historique limité', () => {
    let s = game.createInitialState(teams, 'alternate', 0);
    s = game.declareWinner(s, 0).newState;
    s = game.undo(s);
    expect(s.breakerTeamIndex).toBe(0);
    expect(s.history).toEqual([]);
    expect(game.undo(s)).toBe(s);
    for (let i = 0; i < UNDO_DEPTH + 3; i++) s = game.declareWinner(s, 0).newState;
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });
});
