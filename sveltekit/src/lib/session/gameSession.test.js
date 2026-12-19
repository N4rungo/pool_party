// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { get, readable } from 'svelte/store';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({
  asset: (file) => `/pool_party/${file}`,
  // Comme le vrai resolve() : les groupes de routes « (shell) » disparaissent de l'URL.
  resolve: (route) => `/pool_party${route.replace(/\/\([^)]+\)/g, '') || '/'}`
}));
vi.mock('svelte-i18n', () => ({ t: readable((key) => key) }));

let goto, session, history, match, confirm, toasts, startNext, startFresh, onUndo;

/** Réponse de l'utilisateur à la prochaine boîte de confirmation. */
const answer = (ok) => confirm._resolveConfirm(ok);

const result = (winner) => ({
  history: {
    players: [
      { name: 'Alice', profileId: null },
      { name: 'Bob', profileId: 'p-bob' }
    ],
    winners: [winner],
    scores: { Alice: null, Bob: null }
  },
  match: {
    winners: [winner],
    allScores: [
      { name: 'Alice', score: null },
      { name: 'Bob', score: null }
    ]
  }
});

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  ({ goto } = await import('$app/navigation'));
  vi.mocked(goto).mockClear();
  history = await import('#lib/stores/history.js');
  match = await import('#lib/stores/match.js');
  confirm = await import('#lib/stores/confirm.js');
  toasts = (await import('#lib/stores/toast.js')).toasts;
  const { createGameSession } = await import('./gameSession.svelte.js');
  startNext = vi.fn();
  startFresh = vi.fn();
  onUndo = vi.fn();
  session = createGameSession({ gameId: 'nineball', startNext, startFresh, onUndo });
});

const lastToast = () => get(toasts).at(-1)?.message;

describe('session — partie simple', () => {
  it('démarre en phase setup, la page change la phase', () => {
    expect(session.phase).toBe('setup');
    session.phase = 'game';
    expect(session.phase).toBe('game');
    expect(session.inMatch).toBe(false);
  });

  it('finish : historique enregistré, écran de victoire', () => {
    session.phase = 'game';
    session.finish(result('Bob'));
    expect(session.phase).toBe('win');
    expect(session.showMatchRecap).toBe(false);
    const [e] = get(history.historyStore);
    expect(e).toMatchObject({ gameId: 'nineball', winners: ['Bob'] });
    expect(e.players[1]).toEqual({ name: 'Bob', profileId: 'p-bob' });
  });

  it('undoFinish depuis la victoire : retour en jeu, historique retiré, toast', () => {
    session.phase = 'game';
    session.finish(result('Bob'));
    session.undoFinish();
    expect(session.phase).toBe('game');
    expect(get(history.historyStore)).toEqual([]);
    expect(onUndo).toHaveBeenCalledOnce();
    expect(lastToast()).toBe('toast.finalShotCancelled');
  });

  it('message d’annulation configurable', async () => {
    const { createGameSession } = await import('./gameSession.svelte.js');
    const s = createGameSession({
      gameId: 'pool',
      startNext,
      onUndo,
      undoToast: 'toast.winCancelled'
    });
    s.finish(result('Alice'));
    s.undoFinish();
    expect(lastToast()).toBe('toast.winCancelled');
  });

  it('replay relance la partie suivante', () => {
    session.replay();
    expect(startNext).toHaveBeenCalledOnce();
  });

  it('newGame revient à l’accueil', () => {
    session.newGame();
    expect(goto).toHaveBeenCalledWith('/pool_party/');
  });
});

describe('session — retour à l’accueil', () => {
  it('confirmé : match terminé, accueil', async () => {
    session.beginMatch(true, ['Alice', 'Bob'], 3);
    const p = session.confirmLeave();
    const asked = get(confirm.confirmState);
    expect(asked).toMatchObject({
      message: 'confirm.leaveGame',
      confirmLabel: 'confirm.abandonLabel',
      iconImage: '/pool_party/assets/home.png'
    });
    answer(true);
    await p;
    expect(get(match.matchStore).isActive).toBe(false);
    expect(goto).toHaveBeenCalledWith('/pool_party/');
  });

  it('refusé : on reste, le match continue', async () => {
    session.beginMatch(true, ['Alice', 'Bob'], 3);
    const p = session.confirmLeave();
    answer(false);
    await p;
    expect(get(match.matchStore).isActive).toBe(true);
    expect(goto).not.toHaveBeenCalled();
  });
});

describe('session — match', () => {
  beforeEach(() => {
    session.beginMatch(true, ['Alice', 'Bob'], 3);
    session.phase = 'game';
  });

  it('beginMatch(false) ne démarre rien', async () => {
    match.endMatch();
    session.beginMatch(false, ['Alice', 'Bob'], 3);
    expect(session.inMatch).toBe(false);
  });

  it('finish : résultat du match, récap affiché, la phase ne bouge pas', () => {
    session.finish(result('Alice'));
    expect(session.phase).toBe('game');
    expect(session.showMatchRecap).toBe(true);
    expect(session.match.matchScores).toEqual({ Alice: 1, Bob: 0 });
    expect(session.recapGameNumber).toBe(1);
    expect(session.recapWinners).toEqual(['Alice']);
    expect(session.isLastGame).toBe(false);
  });

  it('undoFinish depuis le récap : match et historique reviennent en arrière', () => {
    session.finish(result('Alice'));
    session.undoFinish();
    expect(session.showMatchRecap).toBe(false);
    expect(session.phase).toBe('game');
    expect(session.match.matchScores).toEqual({ Alice: 0, Bob: 0 });
    expect(session.match.currentGame).toBe(1);
    expect(get(history.historyStore)).toEqual([]);
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('matchNext ferme le récap et lance la partie suivante', () => {
    session.finish(result('Alice'));
    session.matchNext();
    expect(session.showMatchRecap).toBe(false);
    expect(startNext).toHaveBeenCalledOnce();
  });

  it('isLastGame sur la dernière manche', () => {
    session.finish(result('Alice'));
    session.matchNext();
    session.finish(result('Bob'));
    session.matchNext();
    session.finish(result('Alice'));
    expect(session.recapGameNumber).toBe(3);
    expect(session.isLastGame).toBe(true);
  });

  it('matchViewFinal : récap final', () => {
    session.finish(result('Alice'));
    session.matchViewFinal();
    expect(session.showMatchRecap).toBe(false);
    expect(session.showMatchSummary).toBe(true);
    expect(session.matchAbandoned).toBe(false);
  });

  it('matchAbandon confirmé : récap final « abandonné »', async () => {
    session.finish(result('Alice'));
    const p = session.matchAbandon();
    expect(get(confirm.confirmState).message).toBe('confirm.leaveMatch');
    answer(true);
    await p;
    expect(session.showMatchRecap).toBe(false);
    expect(session.showMatchSummary).toBe(true);
    expect(session.matchAbandoned).toBe(true);
  });

  it('matchAbandon refusé : on reste sur le récap', async () => {
    session.finish(result('Alice'));
    const p = session.matchAbandon();
    answer(false);
    await p;
    expect(session.showMatchRecap).toBe(true);
    expect(session.showMatchSummary).toBe(false);
  });

  it('matchPlayAgain : nouveau match, mêmes joueurs et même format', () => {
    session.finish(result('Alice'));
    session.matchViewFinal();
    session.matchPlayAgain();
    expect(session.showMatchSummary).toBe(false);
    expect(session.matchAbandoned).toBe(false);
    expect(get(match.matchStore)).toMatchObject({
      isActive: true,
      gameId: 'nineball',
      players: ['Alice', 'Bob'],
      totalGames: 3,
      currentGame: 1,
      results: [],
      matchScores: { Alice: 0, Bob: 0 }
    });
    expect(startFresh).toHaveBeenCalledOnce();
    expect(startNext).not.toHaveBeenCalled();
  });

  it('matchQuit : match terminé, accueil', () => {
    session.finish(result('Alice'));
    session.matchViewFinal();
    session.matchQuit();
    expect(session.showMatchSummary).toBe(false);
    expect(get(match.matchStore).isActive).toBe(false);
    expect(goto).toHaveBeenCalledWith('/pool_party/');
  });

  it('newGame termine le match en cours', () => {
    session.newGame();
    expect(get(match.matchStore).isActive).toBe(false);
  });
});

describe('session — match resté en cours', () => {
  it('pendingMatch : joueurs et format du match de ce jeu', () => {
    expect(session.pendingMatch()).toBeNull();
    match.startMatch('nineball', ['Alice', 'Bob'], 5);
    expect(session.pendingMatch()).toEqual({ players: ['Alice', 'Bob'], totalGames: 5 });
  });

  it('pendingMatch : ignore le match d’un autre jeu', () => {
    match.startMatch('killer', ['Alice', 'Bob'], 3);
    expect(session.pendingMatch()).toBeNull();
  });
});

describe('session — startFresh par défaut', () => {
  it('reprend startNext', async () => {
    const { createGameSession } = await import('./gameSession.svelte.js');
    const s = createGameSession({ gameId: 'killer', startNext, onUndo });
    s.beginMatch(true, ['A', 'B'], 3);
    s.matchPlayAgain();
    expect(startNext).toHaveBeenCalledOnce();
  });
});
