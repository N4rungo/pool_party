import { describe, it, expect } from 'vitest';
import { GAMES } from '#lib/games.js';
import * as chicago from './chicago.js';
import {
  CHICAGO_MAX_PLAYERS,
  CHICAGO_TRIANGLE,
  chicagoArrival,
  chicagoTarget,
  clearPlaces,
  createInitialState,
  pocketBall,
  remainingPoints,
  settledRanking,
  targetOf,
  foulLost,
  isOut,
  endTurn,
  undo
} from './chicago.js';
import { UNDO_DEPTH } from './undo.js';

const startWith = (first = 0, foulRule = 'respot') =>
  createInitialState(['A', 'B'], { starterIndex: first, foulRule });
const pocket = (s, ...balls) => balls.reduce((st, b) => pocketBall(st, b).newState, s);

describe('chicago', () => {
  it('se joue de 2 à 4 joueurs (registre aligné sur la page)', () => {
    expect(GAMES.find((g) => g.id === 'chicago')).toMatchObject({
      minPlayers: 2,
      maxPlayers: CHICAGO_MAX_PLAYERS
    });
    expect(CHICAGO_MAX_PLAYERS).toBe(4);
  });

  it('objectif : (120 / N) + 1', () => {
    expect([2, 3, 4].map(chicagoTarget)).toEqual([61, 41, 31]);
    expect(createInitialState(['A', 'B', 'C']).target).toBe(41);
    // sauvegarde d'avant la 1.6.36 : 2 joueurs, 61
    const old = startWith(0);
    delete old.target;
    expect(targetOf(old)).toBe(61);
  });

  it('triangle de 15 billes', () => {
    expect(CHICAGO_TRIANGLE.flat()).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it('état initial : scores à 0, le premier de la liste commence', () => {
    expect(createInitialState(['A', 'B']).currentIndex).toBe(0);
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
    const s = createInitialState(['', null]);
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

  it('victoire dès 61 points', () => {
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
    expect(r.outcome.kind).toBe('settled');
    expect(r.outcome.ranking.map((p) => p.score)).toEqual([60, 60]);
    expect(clearPlaces(r.outcome.ranking)).toEqual([]); // égalité : pas de place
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
      const s = pocket(startWith(0, 'lost'), 5);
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

  it('casseur imposé : starterIndex', () => {
    expect(startWith(1).currentIndex).toBe(1);
    expect(startWith(0).currentIndex).toBe(0);
  });

  describe('faute, variante « perdue »', () => {
    const lostGame = () => startWith(0, 'lost');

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
      expect(r.outcome.kind).toBe('settled');
      expect(clearPlaces(r.outcome.ranking)).toEqual(['A', 'B']);
    });

    it('table vide en empochant, avec des billes perdues', () => {
      let s = foulLost(lostGame(), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).newState;
      const r = pocketBall(s, 15); // B empoche la dernière
      expect(r.outcome.kind).toBe('settled');
      expect(r.outcome.ranking[0].name).toBe('B');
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

  describe('3 et 4 joueurs', () => {
    const three = () => createInitialState(['A', 'B', 'C'], { foulRule: 'lost' });

    it('le tour passe à chacun, dans l’ordre', () => {
      let s = three();
      s = endTurn(s);
      expect(s.currentIndex).toBe(1);
      s = endTurn(endTurn(s));
      expect(s.currentIndex).toBe(0);
      expect(foulLost(s, []).newState.currentIndex).toBe(1);
    });

    it('victoire dès 41 à 3 joueurs', () => {
      const r = pocketBall(pocket(three(), 15, 14, 11), 1); // 41
      expect(r.outcome.kind).toBe('win');
      expect(r.outcome.winner.name).toBe('A');
    });

    it('arrivée : la 2e place se joue si quelqu’un peut encore l’atteindre', () => {
      const s = pocket(three(), 15, 14, 11, 1); // A = 41, reste 79
      const a = chicagoArrival(s);
      expect(a.places).toEqual(['A']);
      expect(a.continuePlace).toBe(2);
    });

    it('arrivée : classement déjà figé, pas de place à jouer', () => {
      // B = 30, C = 2, A atteint 41 ; il ne reste que 5 points (billes perdues)
      let s = three();
      s = foulLost(s, []).newState; // main à B
      s = pocket(s, 15, 10, 5); // B = 30
      s = endTurn(s);
      s = pocket(s, 2); // C = 2
      s = foulLost(s, [1, 3, 4, 6, 7, 8, 9]).newState; // main à A, reste 11+12+13+14 = 50
      s = pocket(s, 14, 13, 12); // A = 39
      expect(remainingPoints(s)).toBe(11);
      const r = pocketBall(s, 11); // A = 50 ≥ 41, reste 0
      expect(r.outcome.kind).toBe('win');
      const a = chicagoArrival(r.newState);
      expect(a.continuePlace).toBe(0);
      expect(a.places).toEqual(['A', 'B', 'C']);
    });

    it('la place suivante se joue sans le joueur arrivé', () => {
      let s = pocket(three(), 15, 14, 11, 1); // A = 41
      s = chicagoArrival(s).preview;
      expect(s.players[0].place).toBe(1);
      expect(s.currentIndex).toBe(1);
      s = endTurn(s);
      expect(s.currentIndex).toBe(2);
      expect(endTurn(s).currentIndex).toBe(1); // A ne joue plus
    });

    it('objectif hors d’atteinte : on s’arrête dès que le classement est figé', () => {
      // 4 joueurs, objectif 31 ; les fautes retirent presque tout
      let s = createInitialState(['A', 'B', 'C', 'D'], { foulRule: 'lost' });
      s = pocket(s, 15, 14); // A = 29
      s = foulLost(s, [13, 12, 11, 10, 9, 8, 7]).newState; // B a la main, reste 1..6 = 21
      expect(settledRanking(s)).toBeNull(); // A peut encore atteindre 31
      s = foulLost(s, [6, 5, 4, 3]).newState; // C a la main, reste 1 + 2 = 3
      expect(settledRanking(s)).toBeNull(); // personne ne peut atteindre 31… mais B, C, D à 0
      const r = foulLost(s, [1, 2]); // table vide
      expect(r.outcome.kind).toBe('settled');
      expect(clearPlaces(r.outcome.ranking)).toEqual(['A']); // B, C, D à égalité
    });

    it('classement figé : chaque écart dépasse les points restants', () => {
      let s = three();
      s = pocket(s, 15, 14); // A = 29
      s = foulLost(s, [13, 12, 11, 10, 9, 8, 7, 6]).newState; // B, reste 15
      s = pocket(s, 5); // B = 5 — A : 29 + 10 = 39 < 41
      s = foulLost(s, [4]).newState; // C, reste 1 + 2 + 3 = 6
      // écarts : A-B = 24, B-C = 5 ≤ 6 → C peut encore rattraper B
      expect(settledRanking(s)).toBeNull();
      const r = foulLost(s, [3]); // reste 3 : B-C = 5 > 3
      expect(r.outcome.kind).toBe('settled');
      expect(clearPlaces(r.outcome.ranking)).toEqual(['A', 'B', 'C']);
    });
  });
});

describe('équipes', () => {
  const two = () =>
    chicago.createTeamState(
      [
        { label: 'A', players: ['Alice', 'Chloé'] },
        { label: 'B', players: ['Bob', 'Dan'] }
      ],
      { foulRule: 'lost' }
    );
  const names = (s) => s.players[s.currentIndex].name;

  it('objectif 61, rotation A1 B1 A2 B2', () => {
    let s = two();
    expect(chicago.targetOf(s)).toBe(61);
    const seen = [];
    for (let k = 0; k < 5; k++) {
      seen.push(names(s));
      s = chicago.endTurn(s);
    }
    expect(seen).toEqual(['Alice', 'Bob', 'Chloé', 'Dan', 'Alice']);
  });

  it('2 contre 1 : le joueur seul passe une fois sur deux', () => {
    let s = chicago.createTeamState(
      [
        { label: 'A', players: ['Alice', 'Chloé'] },
        { label: 'Bob', players: ['Bob'] }
      ],
      { starterTeam: 1 }
    );
    const seen = [];
    for (let k = 0; k < 4; k++) {
      seen.push(names(s));
      s = chicago.endTurn(s);
    }
    expect(seen).toEqual(['Bob', 'Alice', 'Bob', 'Chloé']);
  });

  it("les points s'additionnent, l'équipe gagne à 61", () => {
    let s = two();
    let r;
    for (const n of [15, 14, 13]) ({ newState: s } = chicago.pocketBall(s, n)); // Alice 42
    s = chicago.endTurn(s); // Bob
    s = chicago.endTurn(s); // Chloé
    ({ newState: s } = chicago.pocketBall(s, 12)); // A : 54
    ({ newState: s, outcome: r } = chicago.pocketBall(s, 11)); // A : 65
    expect(chicago.teamScore(s, 0)).toBe(65);
    expect(r).toEqual({ kind: 'teamWin', winner: 0 });
    expect(s.players.find((p) => p.name === 'Chloé')).toMatchObject({ score: 23, bestBreak: 23 });
  });

  it('fin figée : l’équipe menée ne peut plus revenir', () => {
    let s = two();
    let r;
    for (const n of [15, 14, 11]) ({ newState: s } = chicago.pocketBall(s, n)); // A : 40
    s = chicago.endTurn(s); // Bob
    ({ newState: s } = chicago.pocketBall(s, 10)); // B : 10
    // il reste 70 points : en perdre 50 sur faute en laisse 20
    ({ newState: s, outcome: r } = chicago.foulLost(s, [13, 12, 9, 8, 7, 1]));
    expect(chicago.remainingPoints(s)).toBe(20);
    expect(r).toEqual({ kind: 'teamWin', winner: 0, settled: true });
  });

  it('égalité quand la table est vide', () => {
    let s = two();
    const lost = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    ({ newState: s } = chicago.pocketBall(s, 15)); // A : 15
    s = chicago.endTurn(s); // Bob
    ({ newState: s } = chicago.pocketBall(s, 14)); // B : 14
    const { outcome: r } = chicago.foulLost(s, lost);
    expect(r).toEqual({ kind: 'teamWin', winner: 0, settled: true });
  });

  it('égalité parfaite : pas de gagnant', () => {
    let s = two();
    ({ newState: s } = chicago.pocketBall(s, 15));
    s = chicago.endTurn(s);
    ({ newState: s } = chicago.pocketBall(s, 14));
    ({ newState: s } = chicago.pocketBall(s, 1)); // B : 15
    const { outcome: r } = chicago.foulLost(s, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(r).toEqual({ kind: 'teamWin', winner: null, settled: true });
  });

  it('annuler garde la rotation', () => {
    let s = chicago.endTurn(chicago.endTurn(two())); // Chloé
    s = chicago.endTurn(s); // Dan
    s = chicago.undo(s);
    expect(names(s)).toBe('Chloé');
    s = chicago.endTurn(s);
    expect(names(s)).toBe('Dan');
  });
});
