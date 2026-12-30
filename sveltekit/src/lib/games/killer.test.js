import { describe, it, expect, vi } from 'vitest';
import {
  JOKER_TYPES,
  KILLER_MAX_LIVES,
  KILLER_MAX_JOKERS,
  createInitialState,
  undo,
  activeIndex,
  canUseJoker,
  doAction,
  drawAndApplyRandomJoker,
  useJoker,
  applyTarget,
  targetCandidates
} from './killer.js';
import { UNDO_DEPTH } from './undo.js';

const setup = (lives = [3, 3, 3]) => lives.map((l, i) => ({ name: 'ABCDEFGHIJ'[i], lives: l }));

const act = (s, type) => doAction(s, type).newState;

describe('killer — état initial', () => {
  it("mode 'choice' : 1 joker de chaque par joueur, pas de pool", () => {
    const s = createInitialState(setup([3, 2]), 'choice');
    expect(s.pool).toEqual([]);
    expect(s.players[0]).toEqual({
      name: 'A',
      lives: 3,
      jokers: { pass: 1, hand: 1, target: 1 },
      jokersUsed: 0,
      eliminated: false
    });
    expect(s.players[1].lives).toBe(2);
    expect(s).toMatchObject({
      currentIndex: 0,
      jokerMode: 'choice',
      forcedTurnFor: null,
      forcedTurnBack: null,
      history: []
    });
  });

  it("mode 'random' : pool de 3 × nb joueurs jokers, mélangé", () => {
    const s = createInitialState(setup([3, 3, 3, 3]), 'random');
    expect(s.pool).toHaveLength(12);
    for (const j of JOKER_TYPES) {
      expect(s.pool.filter((x) => x === j.id)).toHaveLength(4);
    }
    expect(s.players[0].jokers).toEqual({ pass: 0, hand: 0, target: 0 });
  });

  it('autre mode (pas de jokers) : pool vide et aucun joker', () => {
    const s = createInitialState(setup(), 'none');
    expect(s.pool).toEqual([]);
    expect(canUseJoker(s)).toBe(false);
  });

  it("nom vide → 'Joueur'", () => {
    expect(
      createInitialState(
        [
          { name: '', lives: 1 },
          { name: 'B', lives: 1 }
        ],
        'choice'
      ).players[0].name
    ).toBe('Joueur');
  });
});

describe('killer — actions de tir', () => {
  it('hit : aucune vie perdue, joueur suivant', () => {
    const { newState, outcome } = doAction(createInitialState(setup(), 'choice'), 'hit');
    expect(outcome).toEqual({ kind: 'hit', name: 'A' });
    expect(newState.players[0].lives).toBe(3);
    expect(newState.currentIndex).toBe(1);
    expect(newState.history).toHaveLength(1);
  });

  it('miss : −1 vie, joueur suivant', () => {
    const { newState, outcome } = doAction(createInitialState(setup(), 'choice'), 'miss');
    expect(outcome).toEqual({ kind: 'miss', name: 'A', livesLeft: 2 });
    expect(newState.players[0].lives).toBe(2);
    expect(newState.currentIndex).toBe(1);
  });

  it('miss à 1 vie : éliminé, puis sauté dans la rotation', () => {
    let s = createInitialState(setup([3, 1, 3]), 'choice');
    s = act(s, 'hit');
    const r = doAction(s, 'miss');
    expect(r.outcome).toEqual({ kind: 'eliminated', name: 'B' });
    expect(r.newState.players[1]).toMatchObject({ lives: 0, eliminated: true });
    expect(r.newState.currentIndex).toBe(2);
    s = act(r.newState, 'hit');
    expect(s.currentIndex).toBe(0);
    s = act(s, 'hit');
    expect(s.currentIndex).toBe(2); // B sauté
  });

  it('dernier survivant : victoire (le tour n’avance pas)', () => {
    const s = createInitialState(setup([1, 3]), 'choice');
    const { newState, outcome } = doAction(s, 'miss');
    expect(outcome.kind).toBe('win');
    expect(outcome.winner.name).toBe('B');
    expect(newState.currentIndex).toBe(0);
    expect(newState.players[0].eliminated).toBe(true);
  });

  it('noire : +1 vie, plafonnée à 5', () => {
    let s = createInitialState(setup([4, 5]), 'choice');
    let r = doAction(s, 'black');
    expect(r.outcome).toEqual({ kind: 'black', name: 'A', gained: true, newLives: 5 });
    r = doAction(r.newState, 'black');
    expect(r.outcome).toEqual({
      kind: 'black',
      name: 'B',
      gained: false,
      newLives: KILLER_MAX_LIVES
    });
    expect(r.newState.currentIndex).toBe(0);
  });

  it('action inconnue : noop, état inchangé', () => {
    const s = createInitialState(setup(), 'choice');
    const r = doAction(s, 'foo');
    expect(r.outcome).toEqual({ kind: 'noop' });
    expect(r.newState).toBe(s);
  });

  it('ne mute pas l’état d’origine', () => {
    const s = createInitialState(setup(), 'choice');
    const copy = JSON.parse(JSON.stringify(s));
    doAction(s, 'miss');
    expect(s).toEqual(copy);
  });
});

describe('killer — jokers en mode choice', () => {
  it('pass : consommé, main au suivant', () => {
    const s = createInitialState(setup(), 'choice');
    const { newState, action } = useJoker(s, 'pass');
    expect(action).toBe('pass');
    expect(newState.players[0].jokers).toEqual({ pass: 0, hand: 1, target: 1 });
    expect(newState.players[0].jokersUsed).toBe(1);
    expect(newState.currentIndex).toBe(1);
    expect(newState.history).toHaveLength(1);
  });

  it('hand : consommé, le joueur garde la main', () => {
    const { newState } = useJoker(createInitialState(setup(), 'choice'), 'hand');
    expect(newState.currentIndex).toBe(0);
    expect(newState.players[0].jokers.hand).toBe(0);
  });

  it('target : tour forcé du joueur ciblé, puis retour après le joueur d’origine', () => {
    let s = createInitialState(setup([3, 3, 3, 3]), 'choice');
    s = act(s, 'hit'); // B joue
    s = useJoker(s, 'target').newState;
    expect(s.currentIndex).toBe(1);
    expect(targetCandidates(s).map((p) => p.index)).toEqual([0, 2, 3]);
    s = applyTarget(s, 3);
    expect(s.forcedTurnFor).toBe(3);
    expect(s.forcedTurnBack).toBe(1);
    expect(activeIndex(s)).toBe(3);
    expect(canUseJoker(s)).toBe(false); // pas de joker en tour forcé

    // le tir du joueur forcé s'applique à lui
    const r = doAction(s, 'miss');
    expect(r.outcome).toEqual({ kind: 'miss', name: 'D', livesLeft: 2 });
    s = r.newState;
    expect(s.forcedTurnFor).toBe(null);
    expect(s.forcedTurnBack).toBe(null);
    // retour au joueur d'origine (B), qui joue son tour normalement
    expect(s.currentIndex).toBe(1);
    expect(activeIndex(s)).toBe(1);
  });

  it('tour forcé qui élimine le dernier adversaire : victoire du joueur d’origine', () => {
    let s = createInitialState(setup([3, 1]), 'choice');
    s = useJoker(s, 'target').newState;
    s = applyTarget(s, 1);
    const r = doAction(s, 'miss');
    expect(r.outcome.kind).toBe('win');
    expect(r.outcome.winner.name).toBe('A');
  });

  it('applyTarget ne pousse rien dans l’historique (le snapshot est fait par useJoker)', () => {
    let s = createInitialState(setup(), 'choice');
    s = useJoker(s, 'target').newState;
    const n = applyTarget(s, 2);
    expect(n.history).toHaveLength(1);
    // un seul undo annule joker + ciblage
    const back = undo(n);
    expect(back).toMatchObject({ forcedTurnFor: null, currentIndex: 0 });
    expect(back.players[0].jokers.target).toBe(1);
  });

  it('targetCandidates exclut éliminés et joueur actif', () => {
    let s = createInitialState(setup([3, 1, 3]), 'choice');
    s = act(s, 'hit');
    s = act(s, 'miss'); // B éliminé, main à C
    expect(targetCandidates(s).map((p) => p.name)).toEqual(['A']);
  });

  it('canUseJoker : faux après 3 jokers, ou sans joker restant', () => {
    let s = createInitialState(setup(), 'choice');
    expect(canUseJoker(s)).toBe(true);
    s = useJoker(s, 'hand').newState;
    s = useJoker(s, 'target').newState;
    expect(canUseJoker(s)).toBe(true);
    s = useJoker(s, 'pass').newState; // main à B
    s = { ...s, currentIndex: 0 };
    expect(s.players[0].jokersUsed).toBe(KILLER_MAX_JOKERS);
    expect(canUseJoker(s)).toBe(false);
  });

  it('useJoker sur un joker déjà épuisé : compteur borné à 0 mais jokersUsed incrémenté', () => {
    let s = createInitialState(setup(), 'choice');
    s = useJoker(s, 'hand').newState;
    s = useJoker(s, 'hand').newState;
    expect(s.players[0].jokers.hand).toBe(0);
    expect(s.players[0].jokersUsed).toBe(2);
  });
});

describe('killer — jokers en mode random', () => {
  it('drawAndApplyRandomJoker : retire un joker du pool, incrémente jokersUsed, un seul snapshot', () => {
    const s = createInitialState(setup(), 'random');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const first = s.pool[0];
    const { newState, jokerId } = drawAndApplyRandomJoker(s);
    expect(jokerId).toBe(first);
    expect(newState.pool).toHaveLength(8);
    expect(newState.players[0].jokersUsed).toBe(1);
    expect(newState.history).toHaveLength(1);
    expect(newState.currentIndex).toBe(first === 'pass' ? 1 : 0);
  });

  it("tirage 'pass' : la main passe immédiatement", () => {
    const s = { ...createInitialState(setup(), 'random'), pool: ['hand', 'pass'] };
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const { newState, jokerId } = drawAndApplyRandomJoker(s);
    expect(jokerId).toBe('pass');
    expect(newState.pool).toEqual(['hand']);
    expect(newState.currentIndex).toBe(1);
  });

  it("tirage 'target' : rien d'appliqué, il faut ensuite appeler applyTarget", () => {
    const s = { ...createInitialState(setup(), 'random'), pool: ['target'] };
    const { newState, jokerId } = drawAndApplyRandomJoker(s);
    expect(jokerId).toBe('target');
    expect(newState.forcedTurnFor).toBe(null);
    expect(newState.currentIndex).toBe(0);
  });

  it('pool vide : rien ne se passe', () => {
    const s = { ...createInitialState(setup(), 'random'), pool: [] };
    expect(canUseJoker(s)).toBe(false);
    expect(drawAndApplyRandomJoker(s)).toEqual({ newState: s, jokerId: null });
  });

  it('canUseJoker en random : dépend du pool et du plafond de 3', () => {
    const s = createInitialState(setup(), 'random');
    expect(canUseJoker(s)).toBe(true);
    const capped = {
      ...s,
      players: s.players.map((p, i) => (i === 0 ? { ...p, jokersUsed: 3 } : p))
    };
    expect(canUseJoker(capped)).toBe(false);
  });
});

describe('killer — undo', () => {
  it('restaure vies, joueur courant, pool et tour forcé', () => {
    let s = createInitialState(setup(), 'random');
    const s0 = s;
    s = act(s, 'miss');
    s = drawAndApplyRandomJoker(s).newState;
    s = undo(s);
    s = undo(s);
    const strip = ({ history: _history, ...rest }) => rest;
    expect(strip(s)).toEqual(strip(s0));
    expect(s.history).toEqual([]);
  });

  it('sans historique : état inchangé', () => {
    const s = createInitialState(setup(), 'choice');
    expect(undo(s)).toBe(s);
  });

  it(`historique limité à ${UNDO_DEPTH}`, () => {
    let s = createInitialState(setup([5, 5, 5]), 'choice');
    for (let i = 0; i < 14; i++) s = act(s, 'hit');
    expect(s.history).toHaveLength(UNDO_DEPTH);
  });
});
