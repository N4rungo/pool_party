/**
 * Nombre de coups que l'on peut annuler (bouton « ↩ Annuler »), le même
 * dans tous les jeux. Les états précédents sont aussi enregistrés avec la
 * partie en cours : on garde donc une profondeur raisonnable.
 * (Le RDS, joué tentative par tentative, a sa propre limite.)
 */
export const UNDO_DEPTH = 10;
