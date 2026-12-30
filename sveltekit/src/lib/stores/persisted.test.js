// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { persisted, own, readStorage, writeStorage } from './persisted.js';

const KEY = 'pool_party_test';
const list = (extra = {}) =>
  persisted(KEY, {
    fallback: () => [],
    validate: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'number') : undefined),
    ...extra
  });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('persisted', () => {
  it('clé absente : valeur par défaut, rien d’écrit', () => {
    const { store } = list();
    expect(get(store)).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it('relit sans réécrire, puis écrit à chaque changement', () => {
    localStorage.setItem(KEY, '[1, 2]'); // format libre : pas réécrit au chargement
    const { store } = list();
    expect(get(store)).toEqual([1, 2]);
    expect(localStorage.getItem(KEY)).toBe('[1, 2]');
    store.update((v) => [...v, 3]);
    expect(localStorage.getItem(KEY)).toBe('[1,2,3]');
  });

  it.each([
    ['JSON illisible', '{oups'],
    ['mauvais type', '{"a":1}']
  ])('%s : valeur par défaut, original gardé en copie de secours', (_l, raw) => {
    localStorage.setItem(KEY, raw);
    const { store } = list();
    expect(get(store)).toEqual([]);
    expect(localStorage.getItem(KEY)).toBe(raw);
    expect(localStorage.getItem(`${KEY}_backup`)).toBe(raw);
  });

  it('valeur nettoyée : on garde le reste, et l’original en copie', () => {
    localStorage.setItem(KEY, '[1,"x",2]');
    const { store } = list();
    expect(get(store)).toEqual([1, 2]);
    expect(localStorage.getItem(`${KEY}_backup`)).toBe('[1,"x",2]');
  });

  it('la première copie de secours n’est jamais écrasée', () => {
    localStorage.setItem(`${KEY}_backup`, 'première');
    localStorage.setItem(KEY, '{oups');
    list();
    expect(localStorage.getItem(`${KEY}_backup`)).toBe('première');
  });

  it('isEmpty efface la clé ; replacer / reviver pour les Set', () => {
    const replacer = (_k, v) => (v instanceof Set ? { __set: [...v] } : v);
    const reviver = (_k, v) => (v && Array.isArray(v.__set) ? new Set(v.__set) : v);
    const opts = { fallback: () => null, replacer, reviver, isEmpty: (v) => v === null };
    const { store } = persisted(KEY, opts);
    store.set({ s: new Set([1]) });
    expect(localStorage.getItem(KEY)).toBe('{"s":{"__set":[1]}}');
    expect(get(persisted(KEY, opts).store)).toEqual({ s: new Set([1]) });
    store.set(null);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('stockage plein ou indisponible : rien ne plante, la valeur reste en mémoire', () => {
    const { store } = list();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    store.set([4]);
    expect(get(store)).toEqual([4]);
    expect(writeStorage(KEY, 'x')).toBe(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('accès refusé');
    });
    expect(readStorage(KEY)).toBeNull();
    expect(get(list().store)).toEqual([]);
  });
});

describe('own', () => {
  it('ne lit que les propriétés propres', () => {
    const scores = Object.fromEntries([
      ['Alice', 3],
      ['__proto__', 1]
    ]);
    expect(own(scores, 'Alice')).toBe(3);
    expect(own(scores, '__proto__')).toBe(1);
    expect(own(scores, 'constructor')).toBeUndefined();
    expect(own(scores, 'toString')).toBeUndefined();
    expect(own(undefined, 'Alice')).toBeUndefined();
    expect(own(null, 'Alice')).toBeUndefined();
  });
});
