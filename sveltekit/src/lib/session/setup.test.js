import { describe, it, expect } from 'vitest';
import { resizeSetup, nameSetup, profilesByName, playOrder } from './setup.js';

const P = (...names) => names.map((name) => ({ name }));

describe('resizeSetup', () => {
  it('crée les joueurs avec les réglages par défaut', () => {
    expect(resizeSetup([], [], 2, { target: 50 })).toEqual({
      setupPlayers: [
        { name: '', target: 50 },
        { name: '', target: 50 }
      ],
      picks: [
        { name: '', profileId: null },
        { name: '', profileId: null }
      ]
    });
  });

  it('garde les noms, réglages et profils déjà saisis', () => {
    const { setupPlayers, picks } = resizeSetup(
      [{ name: 'Alice', target: 30 }],
      [{ name: 'Alice', profileId: 'p1' }],
      2,
      { target: 50 }
    );
    expect(setupPlayers).toEqual([
      { name: 'Alice', target: 30 },
      { name: '', target: 50 }
    ]);
    expect(picks[0]).toEqual({ name: 'Alice', profileId: 'p1' });
  });

  it('retire les joueurs en trop', () => {
    const { setupPlayers, picks } = resizeSetup(P('A', 'B', 'C'), P('A', 'B', 'C'), 2);
    expect(setupPlayers.map((p) => p.name)).toEqual(['A', 'B']);
    expect(picks).toHaveLength(2);
  });

  it('sans réglage propre au jeu : juste les noms', () => {
    expect(resizeSetup([], [], 1).setupPlayers).toEqual([{ name: '' }]);
  });
});

describe('nameSetup', () => {
  it('reporte les noms saisis (sans espaces), nom par défaut sinon', () => {
    const players = [
      { name: '', x: 2 },
      { name: '', x: 3 }
    ];
    const picks = [{ name: '  Alice ' }, { name: '   ' }];
    expect(nameSetup(players, picks, (i) => `Joueur ${i + 1}`)).toEqual([
      { name: 'Alice', x: 2 },
      { name: 'Joueur 2', x: 3 }
    ]);
  });
});

it('profilesByName : profil de chaque nom saisi', () => {
  expect(
    profilesByName([
      { name: ' Alice ', profileId: 'p1' },
      { name: 'Bob', profileId: null }
    ])
  ).toEqual({ Alice: 'p1', Bob: null });
});

describe('playOrder', () => {
  const players = P('A', 'B', 'C');
  const noMatch = { isActive: false, results: [], currentGame: 1 };
  const reverse = (arr) => [...arr].reverse();
  const inMatch = (currentGame, lastWinner) => ({
    isActive: true,
    currentGame,
    results: Array.from({ length: currentGame - 1 }, () => ({ winners: [lastWinner] }))
  });
  const names = (arr) => arr.map((p) => p.name).join('');

  it('hors match : ordre saisi, ou tirage au sort', () => {
    const opts = { match: noMatch, randomize: false, breakOrder: 'alternate' };
    expect(names(playOrder(players, opts, reverse))).toBe('ABC');
    expect(names(playOrder(players, { ...opts, randomize: true }, reverse))).toBe('CBA');
  });

  it('1re partie d’un match : comme hors match', () => {
    const opts = { match: inMatch(1), randomize: true, breakOrder: 'winner' };
    expect(names(playOrder(players, opts, reverse))).toBe('CBA');
  });

  it('casse alternée : rotation d’un cran par partie', () => {
    const opts = (n) => ({ match: inMatch(n, 'A'), randomize: true, breakOrder: 'alternate' });
    expect(names(playOrder(players, opts(2), reverse))).toBe('BCA');
    expect(names(playOrder(players, opts(3), reverse))).toBe('CAB');
    expect(names(playOrder(players, opts(4), reverse))).toBe('ABC');
  });

  it('le vainqueur casse : on commence par le dernier gagnant', () => {
    const opts = (w) => ({ match: inMatch(2, w), randomize: false, breakOrder: 'winner' });
    expect(names(playOrder(players, opts('C')))).toBe('CAB');
    expect(names(playOrder(players, opts('A')))).toBe('ABC');
    expect(names(playOrder(players, opts('Inconnu')))).toBe('ABC');
  });

  it('ne modifie pas la liste reçue', () => {
    const copy = [...players];
    playOrder(players, { match: inMatch(2, 'B'), randomize: false, breakOrder: 'alternate' });
    expect(players).toEqual(copy);
  });
});
