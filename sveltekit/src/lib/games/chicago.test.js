import { describe, it, expect, vi } from 'vitest';
import { GAMES } from '#lib/games.js';
import {
  CHICAGO_TARGET_SCORE,
  CHICAGO_TRIANGLE,
  createInitialState,
  nextStarter,
  pocketBall,
  foulLost,
  isOut,
  endTurn,
  undo
} from './chicago.js';
import { UNDO_DEPTH } from './undo.js';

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
      { name: 'A', score: 0, bestBreak: 0 },
      { name: 'B', score: 0, bestBreak: 0 }
    ]);
    expect(s.currentBreak).toBe(0);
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
    expect(r.outcome.winner).toEqual({ name: 'A', score: 61, bestBreak: 61 });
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

  describe('break', () => {
    it('cumule les billes du joueur actif, garde le meilleur', () => {
      let s = pocket(startWith(0), 3, 6);
      expect(s.currentBreak).toBe(9);
      expect(s.players[0].bestBreak).toBe(9);
      s = endTurn(s); // la main passe : nouveau break
      expect(s.currentBreak).toBe(0);
      s = pocket(s, 2);
      expect(s.players[1].bestBreak).toBe(2);
      s = pocket(endTurn(s), 4); // A : break de 4, son meilleur reste 9
      expect(s.currentBreak).toBe(4);
      expect(s.players[0].bestBreak).toBe(9);
    });

    it('le break gagnant compte', () => {
      const r = pocketBall(pocket(startWith(0), 15, 14, 13, 12), 7); // 61 d'un coup
      expect(r.outcome.kind).toBe('win');
      expect(r.newState.players[0].bestBreak).toBe(61);
    });

    it('une faute remet le break à 0', () => {
      const s = pocket(createInitialState('A', 'B', 0, 'lost'), 5);
      const r = foulLost(s, [2]);
      expect(r.newState.currentBreak).toBe(0);
      expect(r.newState.players[0].bestBreak).toBe(5);
    });

    it('undo restaure le break en cours et le meilleur', () => {
      const s = pocket(startWith(0), 3, 6);
      const back = undo(s);
      expect(back.currentBreak).toBe(3);
      expect(back.players[0].bestBreak).toBe(3);
      expect(undo(endTurn(s)).currentBreak).toBe(9);
    });

    it('partie sauvegardée avant les breaks : repart de 0', () => {
      const old = pocket(startWith(0), 5);
      delete old.currentBreak;
      old.players = old.players.map(({ name, score }) => ({ name, score }));
      const s = pocketBall(old, 4).newState;
      expect(s.currentBreak).toBe(4);
      expect(s.players[0].bestBreak).toBe(4);
    });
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

  it(`historique limité à ${UNDO_DEPTH}`, () => {
    let s = startWith(0);
    for (let i = 0; i < UNDO_DEPTH + 3; i++) s = endTurn(s);
    expect(s.history).toHaveLength(UNDO_DEPTH);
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

  describe('faute, variante « perdue »', () => {
    const lostGame = () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      return createInitialState('A', 'B', null, 'lost');
    };

    it('par défaut : remise en jeu, aucune bille perdue', () => {
      const s = startWith(0);
      expect(s.foulRule).toBe('respot');
      expect(s.lostBalls.size).toBe(0);
      expect(lostGame().foulRule).toBe('lost');
    });

    it('les billes sélectionnées sortent sans points, la main passe', () => {
      let s = pocket(lostGame(), 3);
      const { newState, outcome } = foulLost(s, [5, 9]);
      expect(outcome).toEqual({ kind: 'continue' });
      expect(newState.currentIndex).toBe(1);
      expect(newState.players.map((p) => p.score)).toEqual([3, 0]);
      expect([...newState.lostBalls]).toEqual([5, 9]);
      expect(isOut(newState, 9) && isOut(newState, 3) && !isOut(newState, 4)).toBe(true);
      // une bille perdue ne peut plus être empochée
      expect(pocketBall(newState, 9).outcome).toEqual({ kind: 'noop' });
    });

    it('faute sans bille : la main passe, rien ne sort', () => {
      const { newState } = foulLost(lostGame(), []);
      expect(newState.currentIndex).toBe(1);
      expect(newState.lostBalls.size).toBe(0);
    });

    it('une bille déjà sortie n’est pas comptée deux fois', () => {
      const s = pocket(lostGame(), 4);
      expect([...foulLost(s, [4, 6]).newState.lostBalls]).toEqual([6]);
    });

    it('undo remet les billes perdues sur la table', () => {
      const s = foulLost(pocket(lostGame(), 2), [7]).newState;
      const back = undo(s);
      expect(back.lostBalls.size).toBe(0);
      expect(back.currentIndex).toBe(0);
      expect(back.foulRule).toBe('lost');
    });

    it('table vide après une faute : le plus haut score gagne', () => {
      let s = pocket(lostGame(), 15, 14, 13); // A : 42
      const rest = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      const r = foulLost(s, rest);
      expect(r.outcome.kind).toBe('win');
      expect(r.outcome.winner.name).toBe('A');
    });

    it('table vide en empochant, avec des billes perdues', () => {
      let s = foulLost(lostGame(), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).newState;
      const r = pocketBall(s, 15); // B empoche la dernière
      expect(r.outcome.kind).toBe('win');
      expect(r.outcome.winner.name).toBe('B');
    });

    it('ancienne sauvegarde sans lostBalls : rien de cassé', () => {
      const old = { ...startWith(0) };
      delete old.lostBalls;
      delete old.foulRule;
      expect(isOut(old, 1)).toBe(false);
      expect(pocketBall(old, 1).newState.lostBalls.size).toBe(0);
      expect(undo(pocketBall(old, 1).newState).lostBalls.size).toBe(0);
    });
  });
});
