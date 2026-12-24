/**
 * Réglages en 3 écrans des jeux à score (nombre de joueurs, noms, récap) et
 * ordre de jeu des parties d'un match. Fonctions pures, partagées par le 14-1,
 * la carambole, le Killer, le Cut Throat, le Casin, le 5 Ball et le Snooker.
 *
 * `setupPlayers` : joueurs du récap `{ name, ...réglages du jeu }`
 * `picks`        : emplacements saisis `{ name, profileId }`
 */
import { shuffle } from '#lib/utils.js';

/**
 * Écran 1 → 2 : ajuste le nombre de joueurs. On garde ce qui a déjà été saisi
 * (retour en arrière), les nouveaux joueurs prennent les réglages `defaults`.
 */
export function resizeSetup(setupPlayers, picks, count, defaults = {}) {
  const nextPlayers = Array.from({ length: count }, (_, i) => ({
    ...defaults,
    ...setupPlayers[i],
    name: setupPlayers[i]?.name ?? ''
  }));
  const nextPicks = Array.from({ length: count }, (_, i) => ({
    name: picks[i]?.name ?? nextPlayers[i].name,
    profileId: picks[i]?.profileId ?? null
  }));
  return { setupPlayers: nextPlayers, picks: nextPicks };
}

/** Écran 2 → 3 : reporte les noms saisis, `defaultName(i)` pour les vides. */
export function nameSetup(setupPlayers, picks, defaultName) {
  return setupPlayers.map((p, i) => ({ ...p, name: picks[i]?.name?.trim() || defaultName(i) }));
}

/** Profil associé à chaque nom, pour l'historique. */
export function profilesByName(picks) {
  return Object.fromEntries(picks.map((p) => [p.name.trim() || p.name, p.profileId]));
}

/**
 * Ordre de jeu d'une partie.
 * - hors match, ou 1re partie d'un match : tirage au sort ou ordre saisi ;
 * - partie suivante, casse alternée : l'ordre de la partie précédente, décalé
 *   d'un cran (le joueur qui jouait en 2e casse) ;
 * - partie suivante, le vainqueur casse : l'ordre de la partie précédente,
 *   en commençant par le dernier gagnant.
 * L'ordre de la partie précédente (`previous`, ses noms) est celui réellement
 * joué, tirage au sort compris : partir de l'ordre saisi mélangerait la casse.
 *
 * @param {Array<{name: string}>} players
 * @param {{ match: { isActive: boolean, results: Array<{winners: string[]}>, currentGame: number },
 *           randomize: boolean, breakOrder: string, previous?: string[] | null }} opts
 *        breakOrder : 'alternate' ou 'winner'
 */
export function playOrder(
  players,
  { match, randomize, breakOrder, previous = null },
  random = shuffle
) {
  if (!match.isActive || match.results.length === 0) {
    return randomize ? random(players) : [...players];
  }
  // Ordre de la partie précédente, avec les joueurs (réglages) de cette partie.
  const prev = (previous ?? []).map((name) => players.find((p) => p.name === name));
  const base = prev.length === players.length && prev.every(Boolean) ? prev : [...players];
  const rotate = (n) => [...base.slice(n), ...base.slice(0, n)];
  if (breakOrder === 'winner') {
    const lastName = match.results[match.results.length - 1]?.winners[0];
    const idx = base.findIndex((p) => p.name === lastName);
    return idx > 0 ? rotate(idx) : [...base];
  }
  return rotate(1 % base.length);
}
