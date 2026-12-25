/**
 * Places d'arrivée, pour les jeux à score à atteindre (14-1, Carambole,
 * Casin, 5-Ball) : à 3 joueurs ou plus, on peut continuer la partie après
 * le premier vainqueur pour départager les suivants.
 *
 * Un joueur arrivé porte sa place (`place: 1, 2…`) dans l'état du jeu : elle
 * est sauvegardée et annulée avec le reste. Les joueurs arrivés ne jouent
 * plus : le tour les saute (`nextActive`).
 */

/** Le joueur est-il encore en jeu ? */
export const isActive = (p) => !p.place;

/** Nombre de joueurs encore en jeu. */
export function remainingCount(players) {
  return players.filter(isActive).length;
}

/**
 * Indice du prochain joueur encore en jeu après `from` (en tournant).
 * Si personne d'autre n'est en jeu, renvoie `from`.
 */
export function nextActive(players, from) {
  for (let step = 1; step <= players.length; step++) {
    const i = (from + step) % players.length;
    if (isActive(players[i])) return i;
  }
  return from;
}

/** Prochaine place à attribuer (1 pour le premier arrivé). */
export function nextPlace(players) {
  return players.filter((p) => p.place).length + 1;
}

/**
 * Le joueur `index` termine à la place suivante. S'il ne reste qu'un joueur
 * en jeu, il prend la dernière place.
 * Le tour passe au joueur suivant encore en jeu. L'historique d'annulation
 * repart de zéro : on ne revient pas, par « Annuler », avant la décision
 * de continuer.
 * `extra` complète l'état du tour suivant (break remis à 0, sélection vidée…).
 */
export function finishPlayer(state, index, extra = {}) {
  let place = nextPlace(state.players);
  let players = state.players.map((p, i) => (i === index ? { ...p, place: place++ } : p));
  if (remainingCount(players) === 1) {
    players = players.map((p) => (isActive(p) ? { ...p, place } : p));
  }
  return {
    ...state,
    ...extra,
    players,
    currentIndex: nextActive(players, index),
    history: []
  };
}

/**
 * Noms dans l'ordre d'arrivée, pour l'historique. Les joueurs pas encore
 * arrivés ne sont pas listés.
 */
export function placesOf(players) {
  return players
    .filter((p) => p.place)
    .sort((a, b) => a.place - b.place)
    .map((p) => p.name);
}

/**
 * Classement : les joueurs arrivés par place, puis les autres du meilleur au
 * moins bon selon `better(a, b)` (négatif si a est devant b).
 */
export function ranking(players, better) {
  const done = players.filter((p) => p.place).sort((a, b) => a.place - b.place);
  const rest = players.filter(isActive).sort(better);
  return [...done, ...rest];
}

/** Médaille d'une place : 🥇 🥈 🥉, puis 🏅. */
export function medal(place) {
  return ['🥇', '🥈', '🥉'][place - 1] ?? '🏅';
}

/**
 * Le joueur dont c'est le tour vient d'arriver (le moteur ne passe pas le
 * tour sur une victoire). Renvoie ce que donnerait son arrivée, sans
 * toucher l'état : on ne la marque qu'au moment de « Continuer », pour que
 * « Annuler » revienne simplement sur le coup gagnant.
 *  - preview       : l'état avec les places à jour (classement, historique)
 *  - place         : sa place
 *  - places        : noms dans l'ordre d'arrivée
 *  - continuePlace : place suivante à jouer, ou 0 s'il n'y a plus de choix
 */
export function arrival(state) {
  const preview = finishPlayer(state, state.currentIndex);
  return {
    preview,
    place: preview.players[state.currentIndex].place,
    places: placesOf(preview.players),
    continuePlace: remainingCount(preview.players) >= 2 ? nextPlace(preview.players) : 0
  };
}
