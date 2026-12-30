// @vitest-environment jsdom
// Les stores lisent localStorage au chargement du module : chaque test
// réinitialise le stockage puis ré-importe le module à neuf.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { get } from 'svelte/store';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

const load = async (key, value) => {
  if (value !== undefined)
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
};
const stored = (key) => JSON.parse(localStorage.getItem(key));
const KEY_MATCH = 'pool_party_match';

describe('match', () => {
  const KEY = 'pool_party_match';

  it('winTarget : la majorité des manches (BO3 = 2, BO5 = 3, BO7 = 4, BO9 = 5)', async () => {
    const { winTarget } = await import('./match.js');
    expect([3, 5, 7, 9].map(winTarget)).toEqual([2, 3, 4, 5]);
  });

  it('état par défaut, et persistance de chaque changement', async () => {
    const m = await import('./match.js');
    expect(get(m.matchStore)).toEqual({
      isActive: false,
      gameId: null,
      totalGames: 3,
      currentGame: 1,
      players: [],
      results: [],
      matchScores: {}
    });
    m.startMatch('pool', ['A', 'B'], 5);
    expect(stored(KEY)).toMatchObject({
      isActive: true,
      gameId: 'pool',
      totalGames: 5,
      matchScores: { A: 0, B: 0 }
    });
  });

  it('recordResult / undoResult', async () => {
    const m = await import('./match.js');
    m.startMatch('nineball', ['A', 'B', 'C'], 3);
    m.recordResult(['A'], [{ name: 'A', score: 1 }]);
    m.recordResult(['A', 'Inconnu'], []);
    let s = get(m.matchStore);
    expect(s.matchScores).toEqual({ A: 2, B: 0, C: 0 });
    expect(s.currentGame).toBe(3);
    expect(s.results).toEqual([
      { gameNumber: 1, winners: ['A'], allScores: [{ name: 'A', score: 1 }] },
      { gameNumber: 2, winners: ['A', 'Inconnu'], allScores: [] }
    ]);
    m.undoResult();
    s = get(m.matchStore);
    expect(s.matchScores.A).toBe(1);
    expect(s.currentGame).toBe(2);
    expect(s.results).toHaveLength(1);
    m.undoResult();
    m.undoResult(); // sans résultat : rien
    expect(get(m.matchStore)).toMatchObject({ currentGame: 1, results: [], matchScores: { A: 0 } });
  });

  it('meilleurs breaks de chaque partie, mis à jour en partie continuée', async () => {
    const m = await import('./match.js');
    m.startMatch('snooker', ['A', 'B', 'C'], 3);
    expect(m.setLastBreaks({ A: 1 })).toBeNull(); // sans résultat : rien
    m.recordResult(['A'], [], { A: 12, B: 30, C: 0 });
    expect(get(m.matchStore).results[0].breaks).toEqual({ A: 12, B: 30, C: 0 });
    // places suivantes : C fait un meilleur break, puis on annule
    expect(m.setLastBreaks({ A: 12, B: 30, C: 18 })).toEqual({ A: 12, B: 30, C: 0 });
    expect(get(m.matchStore).results[0].breaks.C).toBe(18);
    m.setLastBreaks({ A: 12, B: 30, C: 0 });
    expect(get(m.matchStore).results[0].breaks.C).toBe(0);
    m.setLastBreaks(null);
    expect(get(m.matchStore).results[0]).not.toHaveProperty('breaks');
  });

  it('isLastGame et isMatchClinched (BO3 → 2 victoires, BO4 → 2)', async () => {
    const m = await import('./match.js');
    expect(get(m.isLastGame)).toBe(false);
    expect(get(m.isMatchClinched)).toBe(false);
    m.startMatch('pool', ['A', 'B'], 3);
    m.recordResult(['A'], []);
    expect(get(m.isMatchClinched)).toBe(false);
    m.recordResult(['B'], []);
    expect(get(m.isLastGame)).toBe(true);
    m.recordResult(['A'], []);
    expect(get(m.isMatchClinched)).toBe(true);
    expect(get(m.isLastGame)).toBe(false);
    m.startMatch('pool', ['A', 'B'], 4);
    m.recordResult(['B'], []);
    m.recordResult(['B'], []);
    expect(get(m.isMatchClinched)).toBe(true);
  });

  it('endMatch remet à zéro', async () => {
    const m = await import('./match.js');
    m.startMatch('pool', ['A', 'B'], 3);
    m.endMatch();
    expect(get(m.matchStore).isActive).toBe(false);
    expect(stored(KEY).isActive).toBe(false);
  });

  it('relit un match sauvegardé, complété par les valeurs par défaut', async () => {
    await load(KEY, { isActive: true, gameId: 'killer', players: ['X'], results: [] });
    const m = await import('./match.js');
    expect(get(m.matchStore)).toMatchObject({
      isActive: true,
      gameId: 'killer',
      totalGames: 3,
      currentGame: 1
    });
  });

  it.each([
    ['JSON invalide', '{oops'],
    ['isActive manquant', { players: [], results: [] }],
    ['players invalide', { isActive: true, players: 'A', results: [] }]
  ])('données corrompues (%s) → état par défaut', async (_l, value) => {
    await load(KEY, value);
    const m = await import('./match.js');
    expect(get(m.matchStore).isActive).toBe(false);
  });
});

describe('match : noms qui sont aussi des mots de JavaScript', () => {
  const NAMES = ['__proto__', 'constructor', 'toString', 'hasOwnProperty'];

  it('chaque joueur a son score, rien ne fuit vers le prototype', async () => {
    const m = await import('./match.js');
    m.startMatch('killer', NAMES, 5);
    m.recordResult(['__proto__'], []);
    m.recordResult(['constructor', 'toString'], []);
    let s = get(m.matchStore);
    expect(Object.keys(s.matchScores)).toEqual(NAMES);
    expect(Object.values(s.matchScores)).toEqual([1, 1, 1, 0]);
    expect(Object.getPrototypeOf(s.matchScores)).toBe(Object.prototype);
    m.undoResult();
    s = get(m.matchStore);
    expect(Object.values(s.matchScores)).toEqual([1, 0, 0, 0]);
    // relu après un redémarrage
    vi.resetModules();
    const again = await import('./match.js');
    expect(Object.keys(get(again.matchStore).matchScores)).toEqual(NAMES);
  });

  it('un vainqueur hors du match ne crée pas de score (même « constructor »)', async () => {
    const m = await import('./match.js');
    m.startMatch('pool', ['A', 'B'], 3);
    m.recordResult(['constructor'], []);
    expect(get(m.matchStore).matchScores).toEqual({ A: 0, B: 0 });
  });

  it('match enregistré illisible : pas de match, original gardé', async () => {
    await load(KEY_MATCH, { isActive: true, players: ['A'], results: [], matchScores: { A: 'x' } });
    const m = await import('./match.js');
    expect(get(m.matchStore).isActive).toBe(false);
    expect(localStorage.getItem(`${KEY_MATCH}_backup`)).not.toBeNull();
  });
});

describe('history', () => {
  const KEY = 'pool_party_history';
  const DAY = 24 * 3600 * 1000;

  it('recordHistory ajoute une entrée datée avec un id', async () => {
    const h = await import('./history.js');
    const e = h.recordHistory({
      gameId: 'pool',
      players: [{ name: 'A', profileId: 'a' }],
      winners: ['A'],
      scores: { A: null }
    });
    expect(e).toMatchObject({ gameId: 'pool', winners: ['A'], extras: {} });
    expect(typeof e.id).toBe('string');
    expect(typeof e.playedAt).toBe('number');
    expect(stored(KEY)).toEqual([e]);
  });

  it('nettoyage : par profil, par jeu, par date, tout', async () => {
    const now = Date.now();
    await load(KEY, [
      {
        id: '1',
        gameId: 'pool',
        playedAt: now - 40 * DAY,
        players: [{ name: 'A', profileId: 'a' }],
        winners: []
      },
      {
        id: '2',
        gameId: 'snooker',
        playedAt: now - 2 * DAY,
        players: [{ name: 'B', profileId: 'b' }],
        winners: []
      },
      {
        id: '3',
        gameId: 'pool',
        playedAt: now,
        players: [
          { name: 'A', profileId: 'a' },
          { name: 'B', profileId: 'b' }
        ],
        winners: []
      }
    ]);
    const h = await import('./history.js');
    expect(h.getHistoryForProfile('a').map((e) => e.id)).toEqual(['1', '3']);
    expect(h.filterByPeriod(get(h.historyStore), '1d').map((e) => e.id)).toEqual(['3']);
    expect(h.filterByPeriod(get(h.historyStore), '7d').map((e) => e.id)).toEqual(['2', '3']);
    expect(h.filterByPeriod(get(h.historyStore), '30d').map((e) => e.id)).toEqual(['2', '3']);
    expect(h.filterByPeriod(get(h.historyStore), '6m')).toHaveLength(3);
    expect(h.filterByPeriod(get(h.historyStore), 'all')).toHaveLength(3);
    expect(h.filterByPeriod(get(h.historyStore), 'inconnu')).toHaveLength(3);

    h.unlinkProfile('b');
    expect(get(h.historyStore)[2].players[1]).toEqual({ name: 'B', profileId: null });
    // supprimer les parties récentes : celles des 7 derniers jours
    h.deleteHistorySince(now - 7 * DAY);
    expect(get(h.historyStore).map((e) => e.id)).toEqual(['1']);
    h.deleteHistoryForGame('pool');
    expect(get(h.historyStore)).toEqual([]);
    h.recordHistory({ gameId: 'pool', players: [], winners: [], scores: {} });
    h.clearAllHistory();
    expect(stored(KEY)).toEqual([]);
  });

  it('cancelLastHistory retire seulement la dernière partie enregistrée, une seule fois', async () => {
    await load(KEY, [{ id: 'ancienne', gameId: 'pool', playedAt: 0, players: [], winners: [] }]);
    const h = await import('./history.js');
    h.cancelLastHistory(); // rien d'enregistré pendant la session : sans effet
    expect(get(h.historyStore).map((e) => e.id)).toEqual(['ancienne']);
    const a = h.recordHistory({ gameId: 'pool', players: [], winners: ['A'], scores: {} });
    const b = h.recordHistory({ gameId: 'pool', players: [], winners: ['B'], scores: {} });
    h.cancelLastHistory();
    expect(get(h.historyStore).map((e) => e.id)).toEqual(['ancienne', a.id]);
    h.cancelLastHistory(); // déjà annulée : sans effet
    expect(get(h.historyStore).map((e) => e.id)).toEqual(['ancienne', a.id]);
    expect(stored(KEY).map((e) => e.id)).toEqual(['ancienne', a.id]);
    expect(b.id).not.toBe(a.id);
  });

  it('updateHistory complète une entrée, restoreHistory l’annule', async () => {
    const h = await import('./history.js');
    const e = h.recordHistory({ gameId: 'carom', players: [], winners: ['A'], scores: { A: 5 } });
    const before = h.updateHistory(e.id, { places: ['A', 'B'], scores: { A: 5, B: 3 } });
    expect(before).toEqual(e);
    expect(stored(KEY)[0]).toMatchObject({ places: ['A', 'B'], scores: { A: 5, B: 3 } });
    h.restoreHistory(before);
    expect(stored(KEY)).toEqual([e]);
    expect(h.updateHistory('inconnue', { places: [] })).toBe(null);
    h.restoreHistory(null); // sans effet
    expect(stored(KEY)).toEqual([e]);
  });

  it('entrées illisibles écartées, les autres gardées (original en copie)', async () => {
    const ok = { id: 'ok', gameId: 'pool', playedAt: 1, players: [{ name: 'A' }], winners: [] };
    await load(KEY, [
      ok,
      null,
      'texte',
      { ...ok, id: 2 },
      { ...ok, id: 'sans-joueurs', players: undefined },
      { ...ok, id: 'joueur-sans-nom', players: [{}] },
      { ...ok, id: 'scores-tableau', scores: [] }
    ]);
    const h = await import('./history.js');
    expect(get(h.historyStore)).toEqual([ok]);
    expect(localStorage.getItem(`${KEY}_backup`)).toContain('sans-joueurs');
    // les statistiques se calculent sans planter
    const { globalStats } = await import('#lib/utils/stats.js');
    expect(globalStats(get(h.historyStore), 'x').played).toBe(0);
  });

  it('données corrompues → historique vide', async () => {
    await load(KEY, { pas: 'un tableau' });
    const h = await import('./history.js');
    expect(get(h.historyStore)).toEqual([]);
  });
});

describe('profiles', () => {
  it('création (nom nettoyé), renommage, recherche insensible à la casse, suppression', async () => {
    const p = await import('./profiles.js');
    const a = p.createProfile('  Alice ');
    expect(a).toMatchObject({ name: 'Alice' });
    expect(p.getProfile(a.id)).toEqual(a);
    expect(p.findProfileByName(' alice')).toEqual(a);
    expect(p.findProfileByName('bob')).toBe(null);
    p.renameProfile(a.id, ' Alicia ');
    expect(p.getProfile(a.id).name).toBe('Alicia');
    p.deleteProfile(a.id);
    expect(p.getProfile(a.id)).toBe(null);
    expect(JSON.parse(localStorage.getItem('pool_party_profiles'))).toEqual([]);
  });
});

describe('rds', () => {
  it('profils illisibles écartés ; un id « __proto__ » reste un profil comme un autre', async () => {
    await load('pool_party_rds_progress', { a: { maxLevel: 3 }, b: 'x' });
    const r = await import('./rds.js');
    expect(r.getProgress('a')).toEqual({ maxLevel: 3 });
    expect(r.getProgress('b')).toBe(null);
    expect(r.getProgress('constructor')).toBe(null);
    r.saveProgress('__proto__', { lastLevel: 2, maxLevel: 2 });
    expect(r.getProgress('__proto__')).toEqual({ lastLevel: 2, maxLevel: 2 });
    r.deleteProgress('__proto__');
    expect(r.getProgress('__proto__')).toBe(null);
  });

  it('progression par profil, jamais pour un invité', async () => {
    const r = await import('./rds.js');
    expect(r.getProgress('a')).toBe(null);
    expect(r.getProgress(null)).toBe(null);
    r.saveProgress(null, { lastLevel: 3, maxLevel: 3 });
    r.setHideIntro(null, true);
    expect(get(r.rdsProgressStore)).toEqual({});
    expect(r.getHideIntro(null)).toBe(false);

    r.setHideIntro('a', true);
    r.saveProgress('a', { lastLevel: 4, maxLevel: 5 });
    expect(r.getProgress('a')).toEqual({ hideIntro: true, lastLevel: 4, maxLevel: 5 });
    expect(r.getHideIntro('a')).toBe(true);
    r.deleteProgress('a');
    expect(r.getProgress('a')).toBe(null);
  });

  it('données corrompues → {}', async () => {
    localStorage.setItem('pool_party_rds_progress', '[1,2]');
    const r = await import('./rds.js');
    expect(get(r.rdsProgressStore)).toEqual({});
  });
});

describe('favorites', () => {
  it('toggle et persistance', async () => {
    localStorage.setItem('pool_party_favorites', '["pool"]');
    const { favorites } = await import('./favorites.js');
    expect(get(favorites)).toEqual(['pool']);
    favorites.toggle('snooker');
    favorites.toggle('pool');
    expect(get(favorites)).toEqual(['snooker']);
    expect(JSON.parse(localStorage.getItem('pool_party_favorites'))).toEqual(['snooker']);
  });
});

describe('tips', () => {
  const KEY = 'pool_party_tips_hidden';

  it('à chaque lancement, sauf masquées ou après « Rejouer » / reprise', async () => {
    const tp = await import('./tips.js');
    expect(tp.shouldShowTips('chicago')).toBe(true);
    expect(tp.shouldShowTips('chicago')).toBe(true);
    tp.skipNextTips();
    expect(tp.shouldShowTips('chicago')).toBe(false);
    expect(tp.shouldShowTips('chicago')).toBe(true); // le saut ne vaut qu'une fois
    tp.skipNextTips();
    tp.skipNextTips(false); // nouvelle page de jeu : on réarme
    expect(tp.shouldShowTips('chicago')).toBe(true);

    tp.setTipsHidden('chicago', true);
    expect(tp.shouldShowTips('chicago')).toBe(false);
    expect(tp.shouldShowTips('killer')).toBe(true);
    expect(stored(KEY)).toEqual(['chicago']);
    tp.setTipsHidden('chicago', false);
    expect(stored(KEY)).toEqual([]);
  });

  it('données corrompues → rien de masqué', async () => {
    await load(KEY, '{"a":1}');
    const tp = await import('./tips.js');
    expect(tp.tipsHidden('chicago')).toBe(false);
  });
});
