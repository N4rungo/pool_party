import { describe, it, expect } from 'vitest';
import {
  FIVE_BALL_HISTORY_MAX,
  createInitialState,
  activeCueBall,
  selectedTotal,
  isBustRemaining,
  toggleBall,
  validateTurn,
  undo,
  findHintBalls
} from './fiveball.js';

const setup = (t1 = 51, t2 = 51) => [
  { name: 'A', target: t1 },
  { name: 'B', target: t2 }
];
const select = (s, ...balls) => balls.reduce(toggleBall, s);
const play = (s, ...balls) => validateTurn(select(s, ...balls));
/** État après l'engagement (1er tour) passé. */
const afterFirst = (t1 = 51, t2 = 51) => ({
  ...createInitialState(setup(t1, t2)),
  isFirstTurn: false
});

describe('5-ball — bases', () => {
  it('état initial : score = cible', () => {
    expect(createInitialState(setup(51, 31))).toEqual({
      firstCue: 'white',
      players: [
        { name: 'A', target: 51, score: 51 },
        { name: 'B', target: 31, score: 31 }
      ],
      currentIndex: 0,
      turnNumber: 0,
      isFirstTurn: true,
      selected: [],
      history: []
    });
  });

  it('cue ball alternée : blanche aux tours pairs, jaune aux impairs', () => {
    const s = createInitialState(setup());
    expect(activeCueBall(s)).toBe('white');
    expect(activeCueBall({ ...s, turnNumber: 1 })).toBe('yellow');
    expect(activeCueBall({ ...s, turnNumber: 4 })).toBe('white');
  });

  it('cue ball : celui qui casse peut jouer la jaune (match à 2)', () => {
    const s = createInitialState(setup(), 'yellow');
    expect(activeCueBall(s)).toBe('yellow');
    expect(activeCueBall({ ...s, turnNumber: 1 })).toBe('white');
    // sauvegarde d'avant : pas de firstCue, la blanche casse
    const { firstCue: _f, ...old } = s;
    expect(activeCueBall(old)).toBe('white');
  });

  it('undo garde la cue ball de départ', () => {
    let s = createInitialState(setup(), 'yellow');
    s = validateTurn(select(s, 'red', 'blue')).newState;
    s = undo(s);
    expect(s.firstCue).toBe('yellow');
    expect(activeCueBall(s)).toBe('yellow');
  });

  it('toggleBall : ajoute / retire, refuse la cue ball active', () => {
    let s = createInitialState(setup());
    s = select(s, 'red', 'blue', 'yellow');
    expect(s.selected).toEqual(['red', 'blue', 'yellow']);
    expect(selectedTotal(s)).toBe(12);
    s = toggleBall(s, 'blue');
    expect(s.selected).toEqual(['red', 'yellow']);
    expect(toggleBall(s, 'white')).toBe(s);
  });

  it('isBustRemaining : négatif, 1, 2 ou 4', () => {
    expect([-1, 0, 1, 2, 3, 4, 5].map(isBustRemaining)).toEqual([
      true,
      false,
      true,
      true,
      false,
      true,
      false
    ]);
  });
});

describe('5-ball — validateTurn', () => {
  it('coup valide : score décompté, joueur et cue ball suivants, sélection vidée', () => {
    const { newState, outcome } = play(createInitialState(setup()), 'red', 'blue');
    expect(outcome).toEqual({ kind: 'scored', delta: 8 });
    expect(newState.players[0].score).toBe(43);
    expect(newState).toMatchObject({
      currentIndex: 1,
      turnNumber: 1,
      isFirstTurn: false,
      selected: []
    });
    expect(activeCueBall(newState)).toBe('yellow');
  });

  it('moins de 2 billes : faute « count », tour passé sans point', () => {
    let r = play(afterFirst(), 'blue');
    expect(r.outcome).toEqual({
      kind: 'fault',
      reason: 'count',
      detail: '1 seule bille touchée — tour passé.'
    });
    expect(r.newState.players[0].score).toBe(51);
    expect(r.newState.currentIndex).toBe(1);
    r = validateTurn(afterFirst());
    expect(r.outcome.detail).toBe('Aucune bille touchée — tour passé.');
  });

  it('engagement : la rouge est obligatoire au 1er tour seulement', () => {
    const r = play(createInitialState(setup()), 'blue', 'green');
    expect(r.outcome.reason).toBe('engagement');
    expect(r.newState.isFirstTurn).toBe(false);
    expect(r.newState.players[0].score).toBe(51);
    // le joueur suivant n'est plus soumis à l'engagement
    expect(play(r.newState, 'blue', 'green').outcome.kind).toBe('scored');
  });

  it('bust : reste 1/2/4 ou négatif → tour annulé', () => {
    let r = play(afterFirst(9), 'red', 'green'); // reste 6 → ok
    expect(r.outcome.kind).toBe('scored');
    r = play(afterFirst(7), 'red', 'green'); // reste 4
    expect(r.outcome).toEqual({
      kind: 'fault',
      reason: 'bust',
      detail: 'Reste 4 : score impossible à clore — tour annulé.'
    });
    expect(r.newState.players[0].score).toBe(7);
    r = play(afterFirst(5), 'blue', 'green'); // -2
    expect(r.outcome.detail).toBe('Score négatif (-2) — tour annulé.');
  });

  it('0 pile : victoire, le tour ne change pas', () => {
    const { newState, outcome } = play(afterFirst(7), 'blue', 'green');
    expect(outcome.kind).toBe('win');
    expect(outcome.winner).toMatchObject({ name: 'A', score: 0 });
    expect(newState.currentIndex).toBe(0);
    expect(newState.turnNumber).toBe(0);
  });

  it('chaque validation (même fautive) pousse un snapshot', () => {
    let s = createInitialState(setup());
    s = validateTurn(s).newState;
    s = play(s, 'red', 'green').newState;
    expect(s.history).toHaveLength(2);
  });
});

describe('5-ball — undo', () => {
  it('restaure score, joueur, numéro de tour, engagement ; vide la sélection', () => {
    const s0 = createInitialState(setup());
    let s = play(s0, 'red', 'blue').newState;
    s = toggleBall(s, 'green');
    s = undo(s);
    expect(s).toEqual(s0);
    expect(undo(s)).toBe(s);
  });

  it(`historique limité à ${FIVE_BALL_HISTORY_MAX}`, () => {
    let s = createInitialState(setup());
    for (let i = 0; i < 13; i++) s = validateTurn(s).newState;
    expect(s.history).toHaveLength(FIVE_BALL_HISTORY_MAX);
  });
});

describe('5-ball — findHintBalls', () => {
  const at = (score, extra = {}) => ({ ...afterFirst(score), ...extra });

  it('null si pas d’état, sélection en cours, score ≤ 0 ou > 13', () => {
    expect(findHintBalls(null)).toBe(null);
    expect(findHintBalls(at(7, { selected: ['red'] }))).toBe(null);
    expect(findHintBalls(at(14))).toBe(null);
    expect(findHintBalls(at(0))).toBe(null);
  });

  it('combinaison la plus courte, cue ball exclue', () => {
    expect(findHintBalls(at(7))).toEqual(new Set(['green', 'blue'])); // 1+6
    expect(findHintBalls(at(13))).toEqual(new Set(['red', 'green', 'blue', 'yellow']));
    // tour impair : la jaune est la cue ball, la blanche devient jouable
    expect(findHintBalls(at(5, { turnNumber: 1 }))).toEqual(new Set(['green', 'white']));
    expect(findHintBalls(at(5))).toEqual(new Set(['green', 'yellow']));
  });

  it('aucune combinaison possible → null', () => {
    expect(findHintBalls(at(1))).toBe(null);
    expect(findHintBalls(at(2))).toBe(null);
  });

  it('engagement : la rouge doit faire partie de la combinaison', () => {
    const s = { ...createInitialState(setup(7, 7)) };
    expect(findHintBalls(s)).toEqual(new Set(['red', 'green', 'yellow']));
  });
});
