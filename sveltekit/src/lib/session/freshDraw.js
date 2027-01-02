/**
 * Tirages au sort « crédibles » : un tirage ne redonne jamais le même
 * résultat que le tirage précédent du même genre (même ordre de jeu, même
 * casseur…). Un vrai hasard le ferait de temps en temps, et on croirait
 * alors que le bouton ou l'option n'a rien fait.
 *
 * Les tirages précédents sont gardés en mémoire le temps de la visite.
 */
import { shuffle } from '#lib/utils.js';

/** Dernier résultat (sa clé) de chaque genre de tirage. */
const last = new Map();

/**
 * Tire avec `draw` jusqu'à obtenir un résultat différent du dernier tirage
 * `slot` (20 essais, puis `fallback` s'il est donné).
 * @template T
 * @param {string} slot genre du tirage, avec ce qu'il concerne (les joueurs…)
 * @param {() => T} draw
 * @param {{ key?: (v: T) => string, fallback?: (v: T) => T }} [opts]
 * @returns {T}
 */
export function freshDraw(slot, draw, { key = (v) => JSON.stringify(v), fallback } = {}) {
  const prev = last.get(slot);
  let v = draw();
  for (let k = 1; k < 20 && key(v) === prev; k++) v = draw();
  if (key(v) === prev && fallback) v = fallback(v);
  last.set(slot, key(v));
  return v;
}

const nameOf = (x) => (typeof x === 'string' ? x : x?.name);
const SEP = '\u0001';

/**
 * Ordre tiré au sort, différent du dernier tirage avec les mêmes joueurs
 * (joueurs : des noms, ou des objets { name }).
 * @template T
 * @param {T[]} list
 * @param {(l: T[]) => T[]} [random]
 * @returns {T[]}
 */
export function freshShuffle(list, random = shuffle) {
  if (list.length < 2) return [...list];
  const names = list.map(nameOf);
  return freshDraw(`order${SEP}${[...names].sort().join(SEP)}`, () => random(list), {
    key: (l) => l.map(nameOf).join(SEP),
    fallback: (l) => [...l.slice(1), l[0]]
  });
}

/**
 * Index tiré au sort parmi `n` (le casseur…), différent du dernier tirage
 * `slot`.
 */
export function freshIndex(slot, n, random = Math.random) {
  if (n < 2) return 0;
  return freshDraw(slot, () => Math.floor(random() * n), {
    key: String,
    fallback: (i) => (i + 1) % n
  });
}

/** Oublie les tirages précédents (tests). */
export function resetFreshDraws() {
  last.clear();
}
