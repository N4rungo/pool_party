/**
 * Bouton « retour » d'Android : qui le prend en charge ?
 *
 * Chaque élément qui sait réagir au retour s'inscrit ici tant qu'il est
 * affiché : une fenêtre ouverte (elle se ferme), le plateau d'une partie
 * (même effet que le bouton Accueil). C'est le dernier inscrit du niveau le
 * plus haut qui répond : une fenêtre passe toujours avant le plateau.
 * Si personne n'est inscrit, l'appli décide selon la page (#lib/app/android.js).
 */

export const BACK_LEVEL = { page: 0, window: 1 };

/** @type {{ level: number, fn: () => void }[]} */
const handlers = [];

/**
 * @param {() => void} fn
 * @param {number} [level]
 * @returns {() => void} désinscription
 */
export function onBack(fn, level = BACK_LEVEL.window) {
  const entry = { level, fn };
  handlers.push(entry);
  return () => {
    const i = handlers.indexOf(entry);
    if (i >= 0) handlers.splice(i, 1);
  };
}

/** @returns {boolean} true si un élément inscrit a pris en charge le retour */
export function handleBack() {
  let top = null;
  for (const h of handlers) if (!top || h.level >= top.level) top = h;
  if (!top) return false;
  top.fn();
  return true;
}

/**
 * Sans élément inscrit : la page où revenir (id de route), ou null pour
 * quitter l'appli (on est sur l'accueil).
 * @param {string | null} routeId
 * @returns {string | null}
 */
export function backTarget(routeId) {
  switch (routeId) {
    case '/(shell)':
      return null;
    case '/(shell)/stats/[id]':
      return '/(shell)/stats';
    case '/(shell)/privacy':
      return '/(shell)/settings';
    default:
      return '/(shell)';
  }
}
