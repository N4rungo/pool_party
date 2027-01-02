/**
 * Noms des équipes : un duo de pierres précieuses tiré au sort à chaque
 * lancement, une bleue pour l'équipe A (cartes bleues), une rouge pour
 * l'équipe B (cartes rouges). Les noms sont dans l'i18n (`teams.gems.*`).
 */

/** Duos : [pierre bleue, pierre rouge]. */
export const GEM_PAIRS = [
  ['sapphire', 'ruby'],
  ['lapis', 'garnet'],
  ['turquoise', 'coral'],
  ['azurite', 'carnelian'],
  ['iolite', 'spinel'],
  ['tanzanite', 'jasper']
];

let last = -1;

/**
 * Tire un duo (son index), jamais le même deux fois de suite.
 * @param {() => number} [random]
 */
export function drawGemPair(random = Math.random) {
  let i = Math.floor(random() * (GEM_PAIRS.length - 1));
  if (i >= last && last >= 0) i++;
  last = i;
  return i;
}

/**
 * Libellés { a, b } du duo `pair`, traduits par `t` (la fonction de svelte-i18n).
 * @param {(key: string) => string} t
 * @param {number} pair
 */
export function gemLabels(t, pair) {
  const [a, b] = GEM_PAIRS[pair];
  return { a: t(`teams.gems.${a}`), b: t(`teams.gems.${b}`) };
}

/**
 * Ce nom est-il celui d'une équipe (un match en équipes resté en cours) ?
 * Compte aussi les « Équipe A / B » des versions précédentes.
 */
export function isTeamLabel(t, name) {
  const names = GEM_PAIRS.flat().map((g) => t(`teams.gems.${g}`));
  return names.includes(name) || /^(Équipe|Team) [AB]$/.test(name);
}
