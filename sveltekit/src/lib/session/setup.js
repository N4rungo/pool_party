/**
 * Réglages en 3 écrans des jeux à score (nombre de joueurs, noms, récap) et
 * ordre de jeu des parties d'un match. Fonctions pures, partagées par le 14-1,
 * la carambole, le Killer, le Cut Throat, le Casin, le 5 Ball et le Snooker.
 *
 * `setupPlayers` : joueurs du récap `{ name, ...réglages du jeu }`
 * `picks`        : emplacements saisis `{ name, profileId }`
 */
import { shuffle } from '#lib/utils.js';
// Tirages au sort : jamais le même ordre deux fois de suite (freshDraw.js)
import { freshShuffle } from './freshDraw.js';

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
  random = freshShuffle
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

/**
 * Ordre de jeu de la partie suivante d'un match où l'ordre peut être retiré
 * au sort entre les parties (Chicago à 3 ou 4 joueurs).
 * - le casseur : le vainqueur de la partie précédente (« le vainqueur
 *   casse », s'il est seul), sinon chacun son tour, dans l'ordre de la
 *   1re partie (`seats`) : personne ne casse deux fois avant que tout le
 *   monde ait cassé ;
 * - les autres : l'ordre de la partie précédente, à partir du casseur, ou
 *   un nouveau tirage (`reshuffle`), toujours différent de cet ordre-là
 *   (à 3 joueurs : les deux autres échangent leur place).
 * Hors match, ou à la 1re partie : comme playOrder.
 *
 * @param {string[]} names joueurs de la partie
 * @param {{ match: { isActive: boolean, results: Array<{winners: string[]}> },
 *           randomize: boolean, breakOrder: string, previous?: string[] | null,
 *           seats?: string[] | null, reshuffle?: boolean }} opts
 * @returns {string[]}
 */
export function matchOrder(
  names,
  { match, randomize, breakOrder, previous = null, seats = null, reshuffle = false },
  random = freshShuffle
) {
  if (!match.isActive || match.results.length === 0) {
    return randomize ? random(names) : [...names];
  }
  const same = (list) =>
    Array.isArray(list) && list.length === names.length && list.every((n) => names.includes(n));
  const table = same(seats) ? seats : names;
  const base = same(previous) ? previous : table;
  const winners = match.results[match.results.length - 1]?.winners ?? [];
  const breaker =
    breakOrder === 'winner' && winners.length === 1 && names.includes(winners[0])
      ? winners[0]
      : table[match.results.length % table.length];
  const i = base.indexOf(breaker);
  const kept = [...base.slice(i), ...base.slice(0, i)];
  if (reshuffle) return [breaker, ...reshuffled(kept.slice(1), random)];
  return kept;
}

const sameOrder = (a, b) => a.every((n, k) => n === b[k]);

/**
 * Nouveau tirage de `list`, forcément différent de l'ordre de départ dès
 * 2 éléments : « 🔀 Nouvel ordre » change toujours quelque chose. On retire
 * au sort (10 essais au plus), puis, par sécurité, on décale d'un cran.
 */
export function reshuffled(list, random = shuffle) {
  if (list.length < 2) return [...list];
  for (let k = 0; k < 10; k++) {
    const next = random(list);
    if (!sameOrder(next, list)) return next;
  }
  return [...list.slice(1), list[0]];
}

/**
 * Ordre d'une partie en équipes (Chicago) : l'équipe qui casse, et l'ordre
 * de passage dans chaque équipe.
 *
 * Hors match, et à la 1re partie d'un match : équipe et ordre tirés au sort
 * si `randomize`, sinon l'équipe A commence, dans l'ordre saisi.
 * Ensuite : la casse alterne à partir de `firstTeam` (ou va à l'équipe
 * gagnante, option « vainqueur ») ; l'ordre dans chaque équipe est celui de
 * la partie d'avant (`previous`), ou tiré à nouveau avec `reshuffle` : au
 * moins une équipe change alors d'ordre.
 *
 * @param {{ label: string, players: string[] }[]} teams  les deux équipes, ordre saisi
 * @returns {{ teams: { label: string, players: string[] }[], starterTeam: number }}
 */
export function teamOrder(
  teams,
  { match, randomize, breakOrder = 'alternate', previous = null, firstTeam = 0, reshuffle = false },
  random = freshShuffle
) {
  const withPlayers = (list) => teams.map((tm, t) => ({ ...tm, players: list[t] }));
  if (!match.isActive || match.results.length === 0) {
    return randomize
      ? {
          teams: withPlayers(teams.map((tm) => random(tm.players))),
          starterTeam: random([0, 1])[0]
        }
      : { teams: withPlayers(teams.map((tm) => [...tm.players])), starterTeam: 0 };
  }
  const same = (list, t) =>
    Array.isArray(list) &&
    list.length === teams[t].players.length &&
    list.every((n) => teams[t].players.includes(n));
  const base = teams.map((tm, t) => (same(previous?.[t], t) ? previous[t] : tm.players));
  const winners = match.results[match.results.length - 1]?.winners ?? [];
  const winnerTeam = teams.findIndex((tm) => winners.length === 1 && winners[0] === tm.label);
  const starterTeam =
    breakOrder === 'winner' && winnerTeam >= 0
      ? winnerTeam
      : (firstTeam + match.results.length) % 2;
  return {
    teams: withPlayers(reshuffle ? reshuffledTeams(base, random) : base.map((l) => [...l])),
    starterTeam
  };
}

/** Nouveaux ordres dans les équipes : au moins une équipe de 2 ou plus change. */
function reshuffledTeams(lists, random) {
  for (let k = 0; k < 10; k++) {
    const next = lists.map((l) => random(l));
    if (next.some((l, t) => !sameOrder(l, lists[t]))) return next;
  }
  const t = lists.findIndex((l) => l.length > 1);
  return lists.map((l, i) => (i === t ? reshuffled(l, random) : [...l]));
}
