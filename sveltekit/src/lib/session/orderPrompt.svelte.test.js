import { describe, it, expect } from 'vitest';
import { createOrderPrompt } from './orderPrompt.svelte.js';

const P = (...names) => names.map((name) => ({ name }));
/** Session factice : match actif, `results` parties jouées. */
const sessionWith = (results) => ({ match: { isActive: true, results } });

describe('createOrderPrompt', () => {
  it('1re partie : ordre saisi, il devient le tour de table', () => {
    const s = sessionWith([]);
    const o = createOrderPrompt(s);
    const first = o.arrange(P('A', 'B', 'C'), { randomize: false });
    expect(first.map((p) => p.name)).toEqual(['A', 'B', 'C']);
    expect(o.snapshot().seats).toEqual(['A', 'B', 'C']);
  });

  it('garder l’ordre : le casseur tourne, les autres suivent', () => {
    const s = sessionWith([]);
    const o = createOrderPrompt(s);
    o.arrange(P('A', 'B', 'C'), { randomize: false });
    s.match.results.push({ winners: ['A'] });
    const next = o.arrange(P('A', 'B', 'C'), { randomize: true, previous: ['A', 'B', 'C'] });
    expect(next.map((p) => p.name)).toEqual(['B', 'C', 'A']);
  });

  it('nouvel ordre à 3 : les deux autres échangent', () => {
    const s = sessionWith([]);
    const o = createOrderPrompt(s);
    o.arrange(P('A', 'B', 'C'), { randomize: false });
    s.match.results.push({ winners: ['A'] });
    const next = o.arrange(P('A', 'B', 'C'), {
      randomize: true,
      previous: ['A', 'B', 'C'],
      reshuffle: true
    });
    expect(next.map((p) => p.name)).toEqual(['B', 'A', 'C']);
  });

  it('les réglages de chaque joueur suivent leur nom', () => {
    const s = sessionWith([]);
    const o = createOrderPrompt(s);
    const players = [
      { name: 'A', target: 10 },
      { name: 'B', target: 20 }
    ];
    o.arrange(players, { randomize: false });
    s.match.results.push({ winners: ['A'] });
    expect(o.arrange(players, { randomize: false, previous: ['A', 'B'] })).toEqual([
      { name: 'B', target: 20 },
      { name: 'A', target: 10 }
    ]);
  });

  it('question : seulement en match, à 3 joueurs ou plus, ordre aléatoire', () => {
    const starts = [];
    const start = (r) => starts.push(r);
    const s = sessionWith([{ winners: ['A'] }]);
    const o = createOrderPrompt(s);
    o.nextGame({ players: P('A', 'B'), randomize: true, start });
    o.nextGame({ players: P('A', 'B', 'C'), randomize: false, start });
    expect(o.open).toBe(false);
    expect(starts).toEqual([false, false]);

    o.nextGame({ players: P('A', 'B', 'C'), randomize: true, previous: ['A', 'B', 'C'], start });
    expect(o.open).toBe(true);
    expect(o.breaker).toBe('B');
    o.choose(true);
    expect(o.open).toBe(false);
    expect(starts).toEqual([false, false, true]);
  });

  it('« Ne plus demander » retient la réponse jusqu’au prochain match', () => {
    const starts = [];
    const start = (r) => starts.push(r);
    const s = sessionWith([{ winners: ['A'] }]);
    const o = createOrderPrompt(s);
    const ask = () => o.nextGame({ players: P('A', 'B', 'C'), randomize: true, start });
    ask();
    o.choose(true, true);
    ask();
    expect(o.open).toBe(false);
    expect(starts).toEqual([true, true]);

    // nouveau match : on redemande
    o.reset();
    ask();
    expect(o.open).toBe(true);
  });

  it('sauvegarde et reprise', () => {
    const s = sessionWith([{ winners: ['A'] }]);
    const o = createOrderPrompt(s);
    o.nextGame({ players: P('A', 'B', 'C'), randomize: true, start: () => {} });
    o.choose(false, true);
    const copy = createOrderPrompt(s);
    copy.restore(JSON.parse(JSON.stringify(o.snapshot())));
    expect(copy.snapshot()).toEqual(o.snapshot());
    expect(copy.snapshot()).toMatchObject({ askOrder: false, keepChoice: false });
  });
});
