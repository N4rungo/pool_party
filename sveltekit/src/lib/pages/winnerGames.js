/**
 * Jeux « de rotation » (9-Ball, 10-Ball) : même page (RotationGame.svelte),
 * seuls changent la bille du titre et les rappels de règles.
 *
 * - id        : id du jeu (route, historique, clés i18n `<id>.*`, règles)
 * - ball      : numéro de la bille gagnante (titre et icône)
 * - reminders : rappels affichés pendant la partie, clés `<id>.<key>` ;
 *               `highlight` met le rappel en avant.
 */
export const ROTATION_GAMES = {
  nineball: {
    id: 'nineball',
    ball: 9,
    reminders: [{ key: 'reminderLowest' }, { key: 'reminderNine' }, { key: 'reminderFault' }]
  },
  tenball: {
    id: 'tenball',
    ball: 10,
    reminders: [
      { key: 'reminderLowest' },
      { key: 'reminderCall', highlight: true },
      { key: 'reminderTen' },
      { key: 'reminderFault' }
    ]
  }
};
