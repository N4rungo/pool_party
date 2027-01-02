/**
 * Répartition des joueurs en deux équipes (A = 0, B = 1) pendant les réglages.
 * Fonctions pures, partagées par les jeux à équipes (Pool, Blackball, 9-Ball…).
 *
 * `picks` : emplacements de joueurs `{ name, profileId }` (name vide = pas saisi)
 * `teams` : équipe de chaque emplacement, même longueur que `picks`
 */

/** Emplacement vide. */
export const emptyPick = () => ({ name: '', profileId: null });

/**
 * Ajuste le nombre d'emplacements. Les nouveaux alternent A, B, A… selon leur
 * position ; ceux en trop sont retirés à la fin.
 */
export function resizeSlots(picks, teams, n) {
  if (n <= picks.length) return { picks: picks.slice(0, n), teams: teams.slice(0, n) };
  const extra = Array.from({ length: n - picks.length }, (_, k) => picks.length + k);
  return {
    picks: [...picks, ...extra.map(emptyPick)],
    teams: [...teams, ...extra.map((i) => i % 2)]
  };
}

/** Change d'équipe le joueur `i`. */
export function toggleTeam(teams, i) {
  return teams.map((tm, j) => (j === i ? 1 - tm : tm));
}

/**
 * Même répartition, au nom des équipes près : { Alice, Chloé } contre
 * { Bob, Dan } reste la même répartition si les lettres A et B s'échangent.
 */
export function sameSplit(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  const flip = a[0] !== b[0];
  return a.every((tm, i) => (flip ? 1 - tm : tm) === b[i]);
}

/**
 * Répartition aléatoire : la première moitié (arrondie au-dessus) en A.
 * Jamais la répartition `current` (celle affichée) : le bouton « équipes
 * au hasard » change toujours quelque chose, dès 3 joueurs.
 */
export function shuffledTeams(n, random = Math.random, current = null) {
  let teams = drawTeams(n, random);
  for (let k = 0; k < 20 && n > 2 && sameSplit(teams, current); k++) teams = drawTeams(n, random);
  if (n > 2 && sameSplit(teams, current)) {
    // par sécurité : on échange un joueur de chaque équipe
    const i = teams.indexOf(0);
    const j = teams.findIndex((tm, k) => tm === 1 && k !== i);
    teams = teams.map((tm, k) => (k === i || k === j ? 1 - tm : tm));
  }
  return teams;
}

function drawTeams(n, random) {
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const half = Math.round(n / 2);
  const teams = new Array(n).fill(1);
  indices.slice(0, half).forEach((i) => (teams[i] = 0));
  return teams;
}

/**
 * Donne un nom par défaut aux joueurs non saisis, et les place dans l'équipe
 * la moins nombreuse pour équilibrer. Les joueurs nommés gardent leur équipe.
 *
 * @param {(i: number) => string} defaultName  nom de l'emplacement i (« Joueur 3 »)
 */
export function fillUnnamed(picks, teams, defaultName) {
  let countA = picks.filter((p, i) => p.name.trim() && teams[i] === 0).length;
  let countB = picks.filter((p, i) => p.name.trim() && teams[i] === 1).length;
  const newTeams = [...teams];
  const newPicks = picks.map((p, i) => {
    if (p.name.trim()) return p;
    if (countA <= countB) {
      newTeams[i] = 0;
      countA++;
    } else {
      newTeams[i] = 1;
      countB++;
    }
    return { ...p, name: defaultName(i) };
  });
  return { picks: newPicks, teams: newTeams };
}

/** Une des deux équipes est-elle vide ? */
export function hasEmptyTeam(teams) {
  return !teams.includes(0) || !teams.includes(1);
}

/**
 * Équipes de la partie. Une équipe d'un seul joueur prend son nom, sinon
 * le libellé donné (« Équipe A »).
 *
 * @param {{ a: string, b: string }} labels
 */
export function buildTeams(picks, teams, labels) {
  const team = (idx) =>
    picks
      .filter((p, i) => teams[i] === idx && p.name.trim())
      .map((p) => ({ name: p.name.trim(), profileId: p.profileId }));
  const tA = team(0);
  const tB = team(1);
  return [
    { label: tA.length === 1 ? tA[0].name : labels.a, players: tA },
    { label: tB.length === 1 ? tB[0].name : labels.b, players: tB }
  ];
}
