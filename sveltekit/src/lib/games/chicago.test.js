import { describe, it, expect, vi } from 'vitest';
import { GAMES } from '#lib/games.js';
import {
  CHICAGO_TARGET_SCORE,
  CHICAGO_MAX_HISTORY,
  CHICAGO_TRIANGLE,
  createInitialState,
  nextStarter,
  pocketBall,
  endTurn,
  undo
} from './chicago.js';

const startWith = (first = 0) => {
  vi.spyOn(Math, 'random').mockReturnValue(first === 0 ? 0.1 : 0.9);
  return createInitialState('A', 'B');
};
const pocket = (s, ...balls) => balls.reduce((st, b) => pocketBall(st, b).newState, s);

describe('chicago', () => {
  it('se joue à 2 joueurs uniquement (registre aligné sur la page)', () => {
    expect(GAMES.find((g) => g.id === 'chicago')).toMatchObject({ minPlayers: 2, maxPlayers: 2 });
  });

  it('triangle de 15 billes', () => {
    expect(CHICAGO_TRIANGLE.flat()).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it('état initial : scores à 0, premier joueur tiré au sort', () => {
    expect(startWith(0).currentIndex).toBe(0);
    expect(startWith(1).currentIndex).toBe(1);
    const s = startWith(0);
    expect(s.players).toEqual([
      { name: 'A', score: 0 },
      { name: 'B', score: 0 }
    ]);
    expect(s.pocketedBalls).toBeInstanceOf(Set);
    expect(s.pocketedBalls.size).toBe(0);
  });

  it('noms par défaut', () => {
    const s = createInitialState('', null);
    expect(s.players.map((p) => p.name)).toEqual(['Joueur 1', 'Joueur 2']);
  });

  it('empocher : la valeur de la bille va au joueur actif, qui garde la main', () => {
    const { newState, outcome } = pocketBall(startWith(1), 12);
    expect(outcome).toEqual({ kind: 'continue' });
    expect(newState.players[1].score).toBe(12);
    expect(newState.currentIndex).toBe(1);
    expect(newState.pocketedBalls.has(12)).toBe(true);
  });

  it('bille déjà empochée : noop', () => {
    const s = pocket(startWith(0), 5);
    expect(pocketBall(s, 5)).toEqual({ newState: s, outcome: { kind: 'noop' } });
  });

  it(`victoire dès ${CHICAGO_TARGET_SCORE} points`, () => {
    let s = pocket(startWith(0), 15, 14, 13, 12); // 54
    let r = pocketBall(s, 6); // 60
    expect(r.outcome.kind).toBe('continue');
    r = pocketBall(r.newState, 1); // 61
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner).toEqual({ name: 'A', score: 61 });
  });

  it('toutes les billes sorties sans 61 : le meilleur score gagne', () => {
    // total = 120 ; A = 60, B = 60 → nul
    let s = startWith(0);
    s = pocket(s, 15, 14, 13, 11, 7); // A = 60
    s = endTurn(s);
    s = pocket(s, 1, 2, 3, 4, 5, 6, 8, 9, 10);
    const r = pocketBall(s, 12); // B = 60
    expect(r.outcome).toEqual({ kind: 'draw', score: 60 });
  });

  it('toutes les billes sorties, sans égalité ni 61', () => {
    let s = startWith(0);
    s = pocket(s, 15, 14, 13, 11, 6); // A = 59
    s = endTurn(s);
    s = pocket(s, 1, 2, 3, 4, 5, 7, 8, 9, 10);
    const r = pocketBall(s, 12); // B = 61 → victoire au score
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner.name).toBe('B');
  });

  it('endTurn alterne et compte dans l’historique', () => {
    const s = endTurn(startWith(0));
    expect(s.currentIndex).toBe(1);
    expect(endTurn(s).currentIndex).toBe(0);
    expect(s.history).toHaveLength(1);
  });

  it('undo restaure scores, joueur et billes (Set)', () => {
    let s = pocket(startWith(0), 9);
    s = endTurn(s);
    s = pocket(s, 3);
    s = undo(s);
    expect(s.players[1].score).toBe(0);
    expect(s.currentIndex).toBe(1);
    expect([...s.pocketedBalls]).toEqual([9]);
    s = undo(undo(s));
    expect(s.pocketedBalls.size).toBe(0);
    expect(s.history).toEqual([]);
    expect(undo(s)).toBe(s);
  });

  it(`historique limité à ${CHICAGO_MAX_HISTORY}`, () => {
    let s = startWith(0);
    for (let i = 0; i < 8; i++) s = endTurn(s);
    expect(s.history).toHaveLength(CHICAGO_MAX_HISTORY);
  });

  it('ne mute pas l’état d’origine', () => {
    const s = startWith(0);
    pocketBall(s, 4);
    expect(s.pocketedBalls.size).toBe(0);
    expect(s.players[0].score).toBe(0);
  });

  it('casseur imposé : starterIndex prime sur le tirage', () => {
    expect(createInitialState('A', 'B', 1).currentIndex).toBe(1);
    expect(createInitialState('A', 'B', 0).currentIndex).toBe(0);
  });

  describe('nextStarter (mode match)', () => {
    const names = ['A', 'B'];
    it('1re partie (pas de résultat) : tirage au sort', () => {
      expect(
        nextStarter({ breakOrder: 'alternate', previousStarter: 0, lastWinners: null, names })
      ).toBeNull();
    });
    it('alternance : l’autre joueur casse', () => {
      expect(
        nextStarter({ breakOrder: 'alternate', previousStarter: 0, lastWinners: ['A'], names })
      ).toBe(1);
      expect(
        nextStarter({ breakOrder: 'alternate', previousStarter: 1, lastWinners: ['A'], names })
      ).toBe(0);
    });
    it('gagnant qui casse', () => {
      expect(
        nextStarter({ breakOrder: 'winner', previousStarter: 0, lastWinners: ['B'], names })
      ).toBe(1);
      expect(
        nextStarter({ breakOrder: 'winner', previousStarter: null, lastWinners: ['A'], names })
      ).toBe(0);
    });
    it('gagnant qui casse, mais égalité : on alterne', () => {
      expect(
        nextStarter({ breakOrder: 'winner', previousStarter: 0, lastWinners: names, names })
      ).toBe(1);
    });
    it('alternance après reload (casseur précédent inconnu) : tirage', () => {
      expect(
        nextStarter({ breakOrder: 'alternate', previousStarter: null, lastWinners: ['A'], names })
      ).toBeNull();
    });
  });
});
