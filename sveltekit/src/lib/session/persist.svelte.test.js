// @vitest-environment jsdom
// Sauvegarde de la partie en cours : store (#lib/stores/savedGame.js) et
// option `persist` du contrôleur de session. Fichier .svelte.test.js : les
// runes ($state, $effect.root) y sont compilées, comme dans une page.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { flushSync } from 'svelte';
import { get, readable } from 'svelte/store';
// Imports statiques pour la session : un vi.resetModules() rechargerait aussi
// Svelte, et $effect.root (ce fichier) et $effect (la session) ne
// partageraient plus le même runtime.
import { createGameSession } from './gameSession.svelte.js';
import { saveGame, clearSavedGame } from '#lib/stores/savedGame.js';
import { startMatch, endMatch } from '#lib/stores/match.js';
import { toasts } from '#lib/stores/toast.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({
  asset: (file) => `/pool_party/${file}`,
  resolve: (route) => `/pool_party${route.replace(/\/\([^)]+\)/g, '') || '/'}`
}));
vi.mock('svelte-i18n', () => ({ t: readable((key) => key) }));

const KEY = 'pool_party_saved_game';
const stored = () => JSON.parse(localStorage.getItem(KEY));

describe('store savedGame', () => {
  // Le store lit localStorage au chargement : module rechargé à chaque test.
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('écrit, relit (Set compris) et efface', async () => {
    const s = await import('#lib/stores/savedGame.js');
    s.saveGame('chicago', { game: { pocketed: new Set([3, 15]) } }, { players: ['Alice'] });
    expect(stored()).toMatchObject({
      v: 1,
      gameId: 'chicago',
      matchGame: null,
      players: ['Alice']
    });
    expect(stored().data.game.pocketed).toEqual({ __set: [3, 15] });

    vi.resetModules();
    const again = await import('#lib/stores/savedGame.js');
    expect(again.getSavedGame('chicago').data.game.pocketed).toEqual(new Set([3, 15]));
    expect(again.getSavedGame('killer')).toBeNull();
    again.clearSavedGame();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('copie détachée : modifier l’original ne change pas la sauvegarde', async () => {
    const s = await import('#lib/stores/savedGame.js');
    const data = { list: [1] };
    s.saveGame('pool', data);
    data.list.push(2);
    expect(s.getSavedGame('pool').data.list).toEqual([1]);
  });

  it.each([
    ['JSON invalide', '{oups'],
    ['autre version', JSON.stringify({ v: 99, gameId: 'pool', data: {} })],
    ['sans données', JSON.stringify({ v: 1, gameId: 'pool' })]
  ])('%s : ignoré', async (_label, raw) => {
    localStorage.setItem(KEY, raw);
    const s = await import('#lib/stores/savedGame.js');
    expect(get(s.savedGameStore)).toBeNull();
  });
});

describe('session — option persist', () => {
  beforeEach(() => {
    localStorage.clear();
    clearSavedGame();
    endMatch();
  });

  /** Page de jeu minimale : un compteur, sauvegardé pendant la partie. */
  async function mountPage({ restoreThrows = false } = {}) {
    const page = $state({ count: 0, restored: null });
    /** @type {ReturnType<typeof createGameSession>} */
    let session = /** @type {any} */ (undefined);
    const destroy = $effect.root(() => {
      session = createGameSession({
        gameId: 'pool',
        startNext: () => {},
        onUndo: () => {},
        persist: {
          snapshot: () => ({ count: page.count }),
          restore: (d) => {
            if (restoreThrows) throw new Error('format inconnu');
            page.restored = d;
          },
          players: () => ['Alice', 'Bob']
        }
      });
    });
    return { session, page, destroy };
  }

  const result = {
    history: { players: [{ name: 'Alice', profileId: null }], winners: ['Alice'], scores: {} },
    match: { winners: ['Alice'], allScores: [] }
  };

  it('sauvegarde pendant le jeu seulement, à chaque changement', async () => {
    const { session, page, destroy } = await mountPage();
    flushSync();
    expect(stored()).toBeNull(); // setup : rien
    session.phase = 'game';
    flushSync();
    expect(stored()).toMatchObject({
      gameId: 'pool',
      players: ['Alice', 'Bob'],
      data: { count: 0 }
    });
    page.count = 3;
    flushSync();
    expect(stored().data).toEqual({ count: 3 });
    destroy();
  });

  it('fin de partie : sauvegarde effacée ; annulation : de nouveau sauvegardée', async () => {
    const { session, destroy } = await mountPage();
    session.phase = 'game';
    flushSync();
    session.finish(result);
    flushSync();
    expect(stored()).toBeNull();
    session.undoFinish();
    flushSync();
    expect(stored()).not.toBeNull();
    destroy();
  });

  it('resume : restaure la partie, phase jeu, toast', async () => {
    saveGame('pool', { count: 7 });
    const { session, page, destroy } = await mountPage();
    expect(session.resume()).toBe(true);
    expect(session.phase).toBe('game');
    expect(page.restored).toEqual({ count: 7 });
    expect(get(toasts).at(-1).message).toBe('toast.gameResumed');
    destroy();
  });

  it('resume : rien à reprendre pour un autre jeu', async () => {
    saveGame('killer', { count: 7 });
    const { session, destroy } = await mountPage();
    expect(session.resume()).toBe(false);
    expect(session.phase).toBe('setup');
    expect(stored().gameId).toBe('killer'); // la sauvegarde de l'autre jeu reste
    destroy();
  });

  it('resume : sauvegarde illisible ou d’un autre match → effacée', async () => {
    saveGame('pool', { count: 7 });
    let p = await mountPage({ restoreThrows: true });
    expect(p.session.resume()).toBe(false);
    expect(stored()).toBeNull();
    p.destroy();

    saveGame('pool', { count: 7 }, { matchGame: 2 });
    startMatch('pool', ['Alice', 'Bob'], 3); // partie 1, pas 2
    p = await mountPage();
    expect(p.session.resume()).toBe(false);
    expect(stored()).toBeNull();
    p.destroy();
  });
});
