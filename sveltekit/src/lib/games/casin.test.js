import { describe, it, expect } from 'vitest';
import {
  CASIN_ACTIONS,
  createInitialState,
  undo,
  doneCount,
  isComplete,
  isBlocked,
  doAction,
  neutralShot,
  nextPlayer
} from './casin.js';
import { UNDO_DEPTH } from './undo.js';

const setup = (x1 = 1, x2 = 1) => [
  { name: 'A', x: x1 },
  { name: 'B', x: x2 }
];
const ids = CASIN_ACTIONS.map((a) => a.id);

describe('casin', () => {
  it('9 actions, compteurs à 0', () => {
    expect(ids).toHaveLength(9);
    const s = createInitialState(setup(2, 3));
    expect(s.players[0]).toEqual({
      name: 'A',
      x: 2,
      scores: Object.fromEntries(ids.map((id) => [id, 0])),
      lastAction: null
    });
    expect(s.players[1].x).toBe(3);
    expect(createInitialState([{ name: '', x: 1 }]).players[0].name).toBe('Joueur');
  });

  it('doAction : +1 sur l’action, mémorise la dernière action, même joueur', () => {
    const { newState, outcome } = doAction(createInitialState(setup(2)), 'rouge');
    expect(outcome).toEqual({ kind: 'scored', actionId: 'rouge' });
    expect(newState.players[0].scores.rouge).toBe(1);
    expect(newState.players[0].lastAction).toBe('rouge');
    expect(newState.currentIndex).toBe(0);
  });

  it("interdit de répéter l'action qui vient d'être réussie", () => {
    let s = createInitialState(setup(3));
    s = doAction(s, 'libre').newState;
    expect(isBlocked(s.players[0], 'libre')).toBe(true);
    expect(isBlocked(s.players[0], 'rouge')).toBe(false);
    expect(doAction(s, 'libre')).toEqual({ newState: s, outcome: { kind: 'blocked' } });
    // une autre action reste possible, puis la première redevient disponible
    s = doAction(s, 'rouge').newState;
    expect(doAction(s, 'libre').outcome.kind).toBe('scored');
  });

  it('le coup libre et le changement de joueur lèvent le blocage', () => {
    let s = doAction(createInitialState(setup(3)), 'libre').newState;
    expect(doAction(neutralShot(s).newState, 'libre').outcome.kind).toBe('scored');
    s = nextPlayer(nextPlayer(s));
    expect(doAction(s, 'libre').outcome.kind).toBe('scored');
  });

  it('action déjà complète : closed, état inchangé', () => {
    const s = doAction(createInitialState(setup(1)), 'direct').newState;
    expect(doAction(s, 'direct')).toEqual({ newState: s, outcome: { kind: 'closed' } });
  });

  it('doneCount / isComplete selon le X du joueur', () => {
    let s = createInitialState(setup(2));
    s = doAction(s, 'direct').newState;
    expect(doneCount(s.players[0])).toBe(0);
    s = neutralShot(s).newState;
    s = doAction(s, 'direct').newState;
    expect(doneCount(s.players[0])).toBe(1);
    expect(isComplete(s.players[0])).toBe(false);
  });

  it('victoire quand toutes les actions sont faites X fois', () => {
    let s = createInitialState(setup(1));
    let r;
    for (const id of ids) {
      r = doAction(s, id);
      s = r.newState;
    }
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner.name).toBe('A');
    expect(isComplete(r.outcome.winner)).toBe(true);
  });

  it('neutralShot : remet lastAction à null, noop si déjà null', () => {
    let s = createInitialState(setup(2));
    expect(neutralShot(s)).toEqual({ newState: s, outcome: { kind: 'noop' } });
    s = doAction(s, 'bande1').newState;
    const r = neutralShot(s);
    expect(r.outcome).toEqual({ kind: 'reset' });
    expect(r.newState.players[0].lastAction).toBe(null);
    expect(r.newState.currentIndex).toBe(0);
    expect(r.newState.history).toHaveLength(2);
  });

  it('nextPlayer : remet lastAction à null et passe la main (circulaire)', () => {
    let s = doAction(createInitialState(setup(2)), 'casin').newState;
    s = nextPlayer(s);
    expect(s.currentIndex).toBe(1);
    expect(s.players[0].lastAction).toBe(null);
    expect(s.players[0].scores.casin).toBe(1);
    expect(nextPlayer(s).currentIndex).toBe(0);
  });

  it('undo', () => {
    const s0 = createInitialState(setup(2));
    let s = nextPlayer(doAction(s0, 'rouge').newState);
    s = undo(s);
    expect(s.currentIndex).toBe(0);
    expect(s.players[0].lastAction).toBe('rouge');
    s = undo(s);
    expect(s).toEqual(s0);
    expect(undo(s)).toBe(s);
    for (let i = 0; i < 14; i++) s = nextPlayer(s);
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });
});
