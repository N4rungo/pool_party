/**
 * Registre central des jeux disponibles.
 *
 * Chaque entrée : { id, name, icon, category, tableTypes, minPlayers, maxPlayers }
 *  - id         : utilisé dans l'URL (/<id>) et le nom du fichier rules/<id>.md
 *  - name       : affiché sur la carte du launcher
 *  (accroche, catégories et types de table traduits : games.taglines.<id>,
 *  games.categories.<id>, games.tableTypes.<id> dans les fichiers de langue)
 *  - icon       : chemin vers l'image (depuis static/, donc /assets/...)
 *  - category   : 'americain' | 'anglais' | 'francais' | 'snooker' | 'entrainement'  — used for section grouping
 *  - tableTypes : string[]  — types de table compatibles (filtre)
 *  - minPlayers : nombre minimum de joueurs
 *  - maxPlayers : nombre maximum de joueurs *recommandé* : sert au filtre
 *                 « On joue à quoi ? ». On peut lancer une partie à plus
 *                 (jusqu'à PLAYER_LIMIT, sauf limite propre au jeu), avec
 *                 un avertissement.
 *
 * Pour ajouter un jeu, on l'ajoute dans cette liste, on crée la route
 * src/routes/<id>/+page.svelte et le fichier static/rules/<id>.md.
 */

/**
 * Nombre maximum de joueurs, tous jeux confondus : 15, comme les billes d'un
 * triangle. Chaque jeu peut avoir une limite plus basse.
 */
export const PLAYER_LIMIT = 15;

export const CATEGORIES = [
  { id: 'americain' },
  { id: 'anglais' },
  { id: 'francais' },
  { id: 'snooker' },
  { id: 'entrainement' }
];

export const TABLE_TYPES = [
  { id: 'americain' },
  { id: 'anglais' },
  { id: 'francais' },
  { id: 'snooker' },
  { id: 'entrainement' }
];

export const GAMES = [
  {
    id: 'killer',
    name: 'Killer',
    icon: 'assets/bille_8_killer.png',
    category: 'americain',
    tableTypes: ['americain', 'anglais'],
    minPlayers: 2,
    maxPlayers: 15
  },
  {
    id: 'cutthroat',
    name: 'Cutthroat',
    icon: 'assets/bille_1_target.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 15
  },
  {
    id: 'chicago',
    name: 'Chicago',
    icon: 'assets/3_billes_americain.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 2
  },
  {
    id: 'pool',
    name: 'Pool',
    icon: 'assets/bille_8.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 8
  },
  {
    id: 'nineball',
    name: '9 Ball',
    icon: 'assets/bille_9.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'tenball',
    name: '10 Ball',
    icon: 'assets/bille_10.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'straightpool',
    name: '14-1',
    icon: 'assets/triangle_14-1.png',
    category: 'americain',
    tableTypes: ['americain'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'blackball',
    name: 'Blackball',
    icon: 'assets/3_billes_blackball.png',
    category: 'anglais',
    tableTypes: ['anglais'],
    minPlayers: 2,
    maxPlayers: 8
  },
  {
    id: 'carom',
    name: 'Carambole',
    icon: 'assets/3_billes.png',
    category: 'francais',
    tableTypes: ['francais'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'casin',
    name: 'Casin',
    icon: 'assets/3_billes_check.png',
    category: 'francais',
    tableTypes: ['francais'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'fiveball',
    name: '5-Ball',
    icon: 'assets/5-ball.png',
    category: 'francais',
    tableTypes: ['francais'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'snooker',
    name: 'Snooker',
    icon: 'assets/3_billes_snooker.png',
    category: 'snooker',
    tableTypes: ['snooker'],
    minPlayers: 2,
    maxPlayers: 6
  },
  {
    id: 'rds',
    name: 'RDS',
    icon: 'assets/rds.png',
    category: 'entrainement',
    tableTypes: ['entrainement'],
    minPlayers: 1,
    maxPlayers: 1
  }
];

/** Nombre de joueurs recommandé au maximum pour un jeu (Infinity si inconnu). */
export function recommendedMax(gameId) {
  return GAMES.find((g) => g.id === gameId)?.maxPlayers ?? Infinity;
}
