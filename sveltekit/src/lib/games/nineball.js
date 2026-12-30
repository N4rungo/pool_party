import { undoable } from './undo.js';

const { record, undo } = undoable(['players', 'breakOrder', 'breakerIndex']);
export { undo };

/**
 * @param {Array<{name: string, profileId: string|null}>} players - ordre de jeu établi
 * @param {'alternate'|'winner'} breakOrder
 * @param {number|null} initialBreakerIndex - null = aléatoire
 */
export function createInitialState(players, breakOrder, initialBreakerIndex = null) {
  const n = players.length;
  const breakerIndex =
    initialBreakerIndex !== null ? initialBreakerIndex : Math.floor(Math.random() * n);
  return { players, breakOrder, breakerIndex, history: [] };
}

export function declareWinner(state, winnerIndex) {
  const n = state.players.length;
  const newBreakerIndex =
    state.breakOrder === 'winner' ? winnerIndex : (state.breakerIndex + 1) % n;
  const newState = {
    ...state,
    breakerIndex: newBreakerIndex,
    history: record(state)
  };
  return {
    newState,
    outcome: { kind: 'win', winnerIndex, winner: state.players[winnerIndex] }
  };
}
