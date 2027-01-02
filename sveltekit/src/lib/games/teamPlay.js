/**
 * Parties en équipes (Chicago, Snooker) : deux équipes qui alternent, et
 * chacune fait tourner ses joueurs : A1, B1, A2, B2… Une équipe plus petite
 * repasse plus souvent (2 contre 1 : A1, B1, A2, B1).
 */

/**
 * Joueurs (dans l'ordre des équipes), équipes (indices de leurs joueurs) et
 * rotation des tours.
 * @template P
 * @param {{ label: string, players: string[] }[]} teams noms des joueurs de
 *   chaque équipe, dans leur ordre de passage
 * @param {number} starterTeam équipe qui casse
 * @param {(name: string, team: number) => P} makePlayer
 * @returns {{ players: P[], teams: { label: string, members: number[] }[], rotation: number[] }}
 */
export function teamPlayers(teams, starterTeam, makePlayer) {
  const players = [];
  const members = teams.map((tm, t) =>
    tm.players.map((name) => players.push(makePlayer(name, t)) - 1)
  );
  const first = members[starterTeam];
  const second = members[1 - starterTeam];
  const rotation = [];
  for (let k = 0; k < Math.max(first.length, second.length); k++) {
    rotation.push(first[k % first.length], second[k % second.length]);
  }
  return {
    players,
    teams: teams.map((tm, t) => ({ label: tm.label, members: members[t] })),
    rotation
  };
}

/** Tour suivant de la rotation : { turn, currentIndex }. */
export function nextTurn(state) {
  const turn = (state.turn + 1) % state.rotation.length;
  return { turn, currentIndex: state.rotation[turn] };
}
