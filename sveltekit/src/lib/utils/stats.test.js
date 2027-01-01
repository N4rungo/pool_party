import { describe, it, expect } from 'vitest';
import {
  entriesForProfile,
  entriesForProfileAndGame,
  globalStats,
  playedGameIds,
  gameStats,
  globalLeaderboard,
  gameLeaderboard,
  gameSortOptions,
  hasStat,
  entryRanking
} from './stats.js';

const entry = (gameId, players, winners, scores = {}, extras = {}) => ({
  id: Math.random().toString(36),
  gameId,
  playedAt: 0,
  players: players.map(([name, profileId]) => ({ name, profileId })),
  winners,
  scores,
  extras
});

const history = [
  entry(
    'snooker',
    [
      ['Alice', 'a'],
      ['Bob', 'b']
    ],
    ['Alice'],
    { Alice: 80, Bob: 40 },
    { Alice: { breakMax: 30 }, Bob: { breakMax: 0 } }
  ),
  entry(
    'snooker',
    [
      ['Alice', 'a'],
      ['Bob', 'b']
    ],
    ['Bob'],
    { Alice: 50, Bob: 60 },
    { Alice: { breakMax: 21 }, Bob: { breakMax: 12 } }
  ),
  entry(
    'pool',
    [
      ['Alice', 'a'],
      ['Invité', null]
    ],
    ['Invité'],
    { Alice: null, Invité: null }
  ),
  entry(
    'killer',
    [
      ['Bob', 'b'],
      ['Carl', 'c']
    ],
    ['Bob'],
    { Bob: 2, Carl: 0 }
  ),
  // nom renommé depuis : l'entrée garde le nom d'époque
  entry(
    'pool',
    [
      ['Ali', 'a'],
      ['Bob', 'b']
    ],
    ['Ali']
  )
];

const profiles = [
  { id: 'a', name: 'Alice' },
  { id: 'b', name: 'Bob' },
  { id: 'c', name: 'Carl' },
  { id: 'd', name: 'Dan' }
];

describe('stats', () => {
  it('filtrage par profil et jeu', () => {
    expect(entriesForProfile(history, 'a')).toHaveLength(4);
    expect(entriesForProfileAndGame(history, 'a', 'snooker')).toHaveLength(2);
    expect(entriesForProfile(history, null).length).toBe(1); // invités : profileId null
  });

  it('globalStats : victoires par nom porté dans l’entrée', () => {
    expect(globalStats(history, 'a')).toEqual({ played: 4, won: 2, lost: 2, winRate: 50 });
    expect(globalStats(history, 'b')).toEqual({ played: 4, won: 2, lost: 2, winRate: 50 });
    expect(globalStats(history, 'c')).toEqual({ played: 1, won: 0, lost: 1, winRate: 0 });
    expect(globalStats(history, 'zzz')).toEqual({ played: 0, won: 0, lost: 0, winRate: 0 });
  });

  it('winRate arrondi', () => {
    const h = [
      entry('pool', [['X', 'x']], ['X']),
      entry('pool', [['X', 'x']], []),
      entry('pool', [['X', 'x']], [])
    ];
    expect(globalStats(h, 'x').winRate).toBe(33);
  });

  it('playedGameIds', () => {
    expect(playedGameIds(history, 'a').sort()).toEqual(['pool', 'snooker']);
  });

  it('gameStats : scores et breaks (breaks à 0 ignorés)', () => {
    expect(gameStats(history, 'a', 'snooker')).toEqual({
      played: 2,
      won: 1,
      lost: 1,
      winRate: 50,
      avgScore: 65,
      maxScore: 80,
      avgBreak: 26,
      maxBreak: 30
    });
    expect(gameStats(history, 'b', 'snooker')).toMatchObject({ avgBreak: 12, maxBreak: 12 });
  });

  it('gameStats : scores null ou absents → null', () => {
    expect(gameStats(history, 'a', 'pool')).toEqual({
      played: 2,
      won: 1,
      lost: 1,
      winRate: 50,
      avgScore: null,
      maxScore: null,
      avgBreak: null,
      maxBreak: null
    });
    expect(gameStats(history, 'a', 'chicago')).toEqual({
      played: 0,
      won: 0,
      lost: 0,
      winRate: 0,
      avgScore: null,
      maxScore: null,
      avgBreak: null,
      maxBreak: null
    });
  });

  it('globalLeaderboard : tous les profils, tri décroissant (stable)', () => {
    const rows = globalLeaderboard(history, profiles, 'won');
    expect(rows.map((r) => r.profile.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(globalLeaderboard(history, profiles, 'played').map((r) => r.stats.played)).toEqual([
      4, 4, 1, 0
    ]);
  });

  it('gameLeaderboard : seulement les joueurs du jeu, null classé en dernier', () => {
    expect(
      gameLeaderboard(history, profiles, 'snooker', 'maxScore').map((r) => r.profile.id)
    ).toEqual(['a', 'b']);
    expect(
      gameLeaderboard(history, profiles, 'snooker', 'maxBreak').map((r) => r.profile.id)
    ).toEqual(['a', 'b']);
    expect(gameLeaderboard(history, profiles, 'killer').map((r) => r.profile.id)).toEqual([
      'b',
      'c'
    ]);
    const pool = gameLeaderboard(history, profiles, 'pool', 'avgScore');
    expect(pool.map((r) => r.profile.id)).toEqual(['a', 'b']);
  });

  it('stats sans intérêt cachées : vies du Killer, Casin, score du 5-Ball', () => {
    const hist = [
      entry('killer', [['Bob', 'b']], ['Bob'], { Bob: 2 }),
      entry('casin', [['Bob', 'b']], ['Bob'], { Bob: 4 }),
      entry('fiveball', [['Bob', 'b']], ['Bob'], { Bob: 20 }),
      entry('carom', [['Bob', 'b']], ['Bob'], { Bob: 30 }, { Bob: { breakMax: 7 } })
    ];
    for (const id of ['killer', 'casin', 'fiveball']) {
      expect(gameStats(hist, 'b', id)).toMatchObject({ maxScore: null, avgScore: null });
      expect(gameSortOptions(id)).toEqual(['won', 'played', 'winRate']);
    }
    // carambole : séries et score (absents du classement jusqu'ici)
    expect(gameStats(hist, 'b', 'carom')).toMatchObject({ maxScore: 30, maxBreak: 7 });
    expect(gameSortOptions('carom')).toEqual([
      'won',
      'played',
      'winRate',
      'maxScore',
      'avgScore',
      'maxBreak',
      'avgBreak'
    ]);
    // historique d'un joueur : ni les vies, ni le Casin, ni le 5-Ball
    expect(['killer', 'casin', 'fiveball', 'chicago'].map((id) => hasStat(id, 'history'))).toEqual([
      false,
      false,
      false,
      true
    ]);
  });

  it('Chicago : score max / moyen sur les parties à 2 seulement, breaks partout', () => {
    const h = [
      entry(
        'chicago',
        [
          ['Alice', 'a'],
          ['Bob', 'b']
        ],
        ['Alice'],
        { Alice: 64, Bob: 30 },
        {
          Alice: { breakMax: 20 }
        }
      ),
      entry(
        'chicago',
        [
          ['Alice', 'a'],
          ['Bob', 'b'],
          ['Chloé', 'c'],
          ['Dan', 'd']
        ],
        ['Alice'],
        { Alice: 33, Bob: 10, Chloé: 5, Dan: 2 },
        { Alice: { breakMax: 33 } }
      )
    ];
    const s = gameStats(h, 'a', 'chicago');
    expect(s).toMatchObject({ played: 2, won: 2, maxScore: 64, avgScore: 64, maxBreak: 33 });
  });

  it('Chicago en équipes : victoires et breaks, pas de score', () => {
    const team = {
      ...entry(
        'chicago',
        [
          ['Alice', 'a'],
          ['Bob', 'b'],
          ['Chloé', 'c']
        ],
        ['Alice', 'Chloé'],
        { Alice: 50, Bob: 30, Chloé: 12 },
        { Alice: { breakMax: 40 } }
      ),
      teams: [['Alice', 'Chloé'], ['Bob']]
    };
    // même à 2 joueurs (impossible à l'écran, mais sûr) : pas de score
    const duo = {
      ...entry(
        'chicago',
        [
          ['Alice', 'a'],
          ['Bob', 'b']
        ],
        ['Alice'],
        { Alice: 61, Bob: 0 }
      ),
      teams: [['Alice'], ['Bob']]
    };
    const s = gameStats([team, duo], 'a', 'chicago');
    expect(s).toMatchObject({ played: 2, won: 2, maxScore: null, avgScore: null, maxBreak: 40 });
  });

  describe('entryRanking (détail d’une partie)', () => {
    const pl = (...names) => names.map((n) => [n, n === 'Invité' ? null : n.toLowerCase()]);

    it('ordre d’arrivée connu : suivi, avec la place', () => {
      const e = {
        ...entry('fiveball', pl('A', 'B', 'C'), ['C'], { A: 10, B: 20, C: 30 }),
        places: ['C', 'A', 'B']
      };
      expect(entryRanking(e).map((r) => [r.name, r.place, r.winner, r.score])).toEqual([
        ['C', 1, true, null], // score du 5-Ball : pas affiché
        ['A', 2, false, null],
        ['B', 3, false, null]
      ]);
    });

    it('sans ordre : vainqueurs, puis score décroissant, avec les breaks', () => {
      const e = entry(
        'snooker',
        pl('A', 'B', 'C'),
        ['B'],
        { A: 20, B: 50, C: 40 },
        { A: { breakMax: 8 }, B: { breakMax: 21 } }
      );
      expect(entryRanking(e).map((r) => [r.name, r.place, r.score, r.breakMax])).toEqual([
        ['B', null, 50, 21],
        ['C', null, 40, null],
        ['A', null, 20, 8]
      ]);
    });

    it('sans score qui ait un sens : vainqueurs puis ordre de jeu', () => {
      const e = entry('killer', pl('A', 'Invité', 'C'), ['C'], { A: 0, Invité: 0, C: 2 });
      expect(entryRanking(e).map((r) => [r.name, r.score])).toEqual([
        ['C', null],
        ['A', null],
        ['Invité', null]
      ]);
    });

    it('anciennes entrées sans scores ni extras', () => {
      const e = { ...entry('carom', pl('A', 'B'), ['A']), scores: undefined, extras: undefined };
      expect(entryRanking(e).map((r) => [r.name, r.score, r.breakMax])).toEqual([
        ['A', null, null],
        ['B', null, null]
      ]);
    });
  });
});
