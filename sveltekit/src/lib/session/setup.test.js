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

  it('casse alternée : l’ordre de la partie précédente, décalé d’un cran', () => {
    const opts = (n, previous) => ({
      match: inMatch(n, 'A'),
      randomize: true,
      breakOrder: 'alternate',
      previous
    });
    // 1re partie tirée au sort : C, B, A. Ensuite chacun casse à son tour,
    // dans ce même ordre de jeu (le tirage n'est pas oublié).
    const g1 = playOrder(players, opts(1), reverse);
    expect(names(g1)).toBe('CBA');
    const g2 = playOrder(
      players,
      opts(
        2,
        g1.map((p) => p.name)
      ),
      reverse
    );
    expect(names(g2)).toBe('BAC');
    const g3 = playOrder(
      players,
      opts(
        3,
        g2.map((p) => p.name)
      ),
      reverse
    );
    expect(names(g3)).toBe('ACB');
    const g4 = playOrder(
      players,
      opts(
        4,
        g3.map((p) => p.name)
      ),
      reverse
    );
    expect(names(g4)).toBe('CBA');
  });

  it('casse alternée à 2 : chacun son tour, quel que soit le tirage', () => {
    const two = [{ name: 'A' }, { name: 'B' }];
    const opts = (n, previous) => ({
      match: inMatch(n, 'A'),
      randomize: true,
      breakOrder: 'alternate',
      previous
    });
    let order = playOrder(two, opts(1), reverse); // tirage : B casse
    const breakers = [order[0].name];
    for (let n = 2; n <= 5; n++) {
      order = playOrder(
        two,
        opts(
          n,
          order.map((p) => p.name)
        ),
        reverse
      );
      breakers.push(order[0].name);
    }
    expect(breakers.join('')).toBe('BABAB');
  });

  it('sans ordre précédent connu : repart de l’ordre saisi', () => {
    const opts = { match: inMatch(2, 'A'), randomize: false, breakOrder: 'alternate' };
    expect(names(playOrder(players, opts))).toBe('BCA');
    expect(names(playOrder(players, { ...opts, previous: ['X', 'Y', 'Z'] }))).toBe('BCA');
  });

  it('le vainqueur casse : on commence par le dernier gagnant', () => {
    const opts = (w) => ({ match: inMatch(2, w), randomize: false, breakOrder: 'winner' });
    expect(names(playOrder(players, opts('C')))).toBe('CAB');
    expect(names(playOrder(players, opts('A')))).toBe('ABC');
    expect(names(playOrder(players, opts('Inconnu')))).toBe('ABC');
  });

  it('le vainqueur casse, après un tirage : dans l’ordre de la partie précédente', () => {
    const opts = {
      match: inMatch(2, 'B'),
      randomize: true,
      breakOrder: 'winner',
      previous: ['C', 'B', 'A']
    };
    expect(names(playOrder(players, opts, reverse))).toBe('BAC');
  });

  it('ne modifie pas la liste reçue', () => {
    const copy = [...players];
    playOrder(players, { match: inMatch(2, 'B'), randomize: false, breakOrder: 'alternate' });
    expect(players).toEqual(copy);
  });
});
