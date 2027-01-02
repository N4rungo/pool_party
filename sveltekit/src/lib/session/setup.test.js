import { describe, it, expect } from 'vitest';
import {
  resizeSetup,
  nameSetup,
  profilesByName,
  playOrder,
  matchOrder,
  teamOrder,
  reshuffled
} from './setup.js';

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

describe('matchOrder', () => {
  const reverse = (list) => [...list].reverse();
  const match = (...winners) => ({ isActive: true, results: winners.map((w) => ({ winners: w })) });
  const opts = (m, extra = {}) => ({
    match: m,
    randomize: true,
    breakOrder: 'alternate',
    seats: ['A', 'B', 'C', 'D'],
    ...extra
  });
  const names = ['A', 'B', 'C', 'D'];

  it('hors match ou 1re partie : tirage, ou ordre saisi', () => {
    expect(matchOrder(names, opts({ isActive: false, results: [] }), reverse)).toEqual([
      'D',
      'C',
      'B',
      'A'
    ]);
    expect(matchOrder(names, opts(match(), { randomize: false }))).toEqual(names);
  });

  it('casse alternée : chacun son tour, dans l’ordre de la 1re partie', () => {
    const order = (results, previous, reshuffle = false) =>
      matchOrder(names, opts(match(...results), { previous, reshuffle }), reverse)[0];
    // même après des tirages, la casse suit A, B, C, D, A…
    expect(order([['A']], ['A', 'B', 'C', 'D'])).toBe('B');
    expect(order([['A'], ['C']], ['B', 'D', 'A', 'C'], true)).toBe('C');
    expect(order([['A'], ['C'], ['C']], ['C', 'A', 'B', 'D'])).toBe('D');
    expect(order([['A'], ['C'], ['C'], ['B']], ['D', 'B', 'C', 'A'])).toBe('A');
  });

  it('garder l’ordre : celui de la partie précédente, à partir du casseur', () => {
    expect(matchOrder(names, opts(match(['A']), { previous: ['A', 'C', 'B', 'D'] }))).toEqual([
      'B',
      'D',
      'A',
      'C'
    ]);
  });

  it('nouvel ordre : le casseur d’abord, les autres retirés au sort', () => {
    // ordre gardé : B, C, D, A ; le tirage (ici inversé) porte sur C, D, A
    expect(
      matchOrder(
        names,
        opts(match(['A']), { previous: ['A', 'B', 'C', 'D'], reshuffle: true }),
        reverse
      )
    ).toEqual(['B', 'A', 'D', 'C']);
  });

  it('le vainqueur casse (seul vainqueur), sinon chacun son tour', () => {
    const o = (winners) =>
      matchOrder(names, opts(match(winners), { breakOrder: 'winner', previous: names }))[0];
    expect(o(['C'])).toBe('C');
    expect(o(['C', 'D'])).toBe('B');
  });

  it('ordre précédent ou places inconnus (page rechargée) : ordre saisi', () => {
    expect(matchOrder(names, opts(match(['A']), { previous: null, seats: null }))).toEqual([
      'B',
      'C',
      'D',
      'A'
    ]);
  });
});

describe('teamOrder', () => {
  const teams = [
    { label: 'A', players: ['Alice', 'Chloé'] },
    { label: 'B', players: ['Bob', 'Dan'] }
  ];
  const reverse = (list) => [...list].reverse();
  const match = (results = []) => ({ isActive: true, results });

  it('hors match : ordre saisi, A commence', () => {
    const r = teamOrder(teams, { match: { isActive: false, results: [] }, randomize: false });
    expect(r.starterTeam).toBe(0);
    expect(r.teams.map((tm) => tm.players)).toEqual([
      ['Alice', 'Chloé'],
      ['Bob', 'Dan']
    ]);
  });

  it('aléatoire : ordres et équipe tirés au sort', () => {
    const r = teamOrder(teams, { match: match(), randomize: true }, reverse);
    expect(r.starterTeam).toBe(1);
    expect(r.teams[0].players).toEqual(['Chloé', 'Alice']);
  });

  it('casse alternée à partir de la 1re équipe, ordre de la partie d’avant', () => {
    const previous = [
      ['Chloé', 'Alice'],
      ['Dan', 'Bob']
    ];
    const r = teamOrder(teams, {
      match: match([{ winners: ['B'] }]),
      randomize: true,
      breakOrder: 'alternate',
      previous,
      firstTeam: 1
    });
    expect(r.starterTeam).toBe(0);
    expect(r.teams.map((tm) => tm.players)).toEqual(previous);
  });

  it('le vainqueur casse ; nouvel ordre dans les équipes', () => {
    const r = teamOrder(
      teams,
      {
        match: match([{ winners: ['B'] }]),
        randomize: true,
        breakOrder: 'winner',
        firstTeam: 1,
        reshuffle: true
      },
      reverse
    );
    expect(r.starterTeam).toBe(1);
    expect(r.teams[1].players).toEqual(['Dan', 'Bob']);
  });

  it('égalité en mode vainqueur : la casse alterne', () => {
    const r = teamOrder(teams, {
      match: match([{ winners: ['A', 'B'] }]),
      randomize: false,
      breakOrder: 'winner',
      firstTeam: 0
    });
    expect(r.starterTeam).toBe(1);
  });
});

describe('nouvel ordre : toujours différent', () => {
  const same = (list) => [...list]; // tirage qui ne change rien
  const match = (results) => ({ isActive: true, results });

  it('reshuffled : change l’ordre même si le tirage retombe pareil', () => {
    expect(reshuffled(['A', 'B'], same)).toEqual(['B', 'A']);
    expect(reshuffled(['A', 'B', 'C'], same)).not.toEqual(['A', 'B', 'C']);
    expect(reshuffled(['A'], same)).toEqual(['A']);
  });

  it('reshuffled : un vrai tirage différent est gardé', () => {
    let calls = 0;
    const flaky = (list) => (++calls < 3 ? [...list] : [...list].reverse());
    expect(reshuffled(['A', 'B', 'C'], flaky)).toEqual(['C', 'B', 'A']);
    expect(calls).toBe(3);
  });

  it('à 3 joueurs, les deux autres échangent leur place', () => {
    const opts = {
      match: match([{ winners: ['A'] }]),
      randomize: true,
      breakOrder: 'alternate',
      previous: ['A', 'B', 'C'],
      seats: ['A', 'B', 'C']
    };
    const kept = matchOrder(['A', 'B', 'C'], opts);
    expect(kept).toEqual(['B', 'C', 'A']);
    // même un tirage qui ne change rien donne un nouvel ordre
    expect(matchOrder(['A', 'B', 'C'], { ...opts, reshuffle: true }, same)).toEqual([
      'B',
      'A',
      'C'
    ]);
    // et un vrai tirage aussi, quel qu'il soit
    for (let k = 0; k < 20; k++) {
      expect(matchOrder(['A', 'B', 'C'], { ...opts, reshuffle: true })).toEqual(['B', 'A', 'C']);
    }
  });

  it('en équipes, au moins une équipe change d’ordre', () => {
    const teams = [
      { label: 'A', players: ['Alice', 'Chloé'] },
      { label: 'B', players: ['Bob', 'Dan'] }
    ];
    const r = teamOrder(
      teams,
      { match: match([{ winners: ['A'] }]), randomize: true, reshuffle: true },
      same
    );
    expect(r.teams.map((tm) => tm.players)).toEqual([
      ['Chloé', 'Alice'],
      ['Bob', 'Dan']
    ]);
    for (let k = 0; k < 20; k++) {
      const t = teamOrder(teams, {
        match: match([{ winners: ['A'] }]),
        randomize: true,
        reshuffle: true
      });
      expect(t.teams.map((tm) => tm.players)).not.toEqual([
        ['Alice', 'Chloé'],
        ['Bob', 'Dan']
      ]);
    }
  });
});
