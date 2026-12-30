/**
 * Mise en page des billes du Cutthroat : taille des billes et nombre de
 * colonnes, selon le nombre de billes par joueur et la largeur disponible.
 * Fonctions pures, sans DOM : testées dans cutthroatLayout.test.js.
 */

/** Largeur à partir de laquelle on passe à la disposition tablette. */
export const TABLET_WIDTH = 700;

const BALL_MAX = 48;
/** En dessous, les billes passent sur deux lignes plutôt que de rapetisser. */
const BALL_MIN_ONE_ROW = 40;
/** Espace entre deux billes, et marge intérieure d'un bouton de bille (×2). */
export const BALL_GAP = 8;
const BUTTON_PADDING = 4;
const CARD_PADDING = 28;
const ZOOM_GAP = 12;
const ZOOM_MAX = 72;

/**
 * @param {number} perPlayer  billes par joueur
 * @param {number} listWidth  largeur de la liste des joueurs (= d'une carte en une colonne), en px
 * @param {boolean} tablet
 * @returns {{ size: number, rowWidth: number | null }}
 *   size : diamètre d'une bille ; rowWidth : largeur maximale de la rangée
 *   (null quand les billes sont sur la ligne du nom). Avec une largeur fixée,
 *   les billes en trop passent à la ligne suivante, centrée elle aussi :
 *   7 billes donnent 4 + 3, les 3 calées entre celles du dessus.
 */
export function ballLayout(perPlayer, listWidth, tablet) {
  if (tablet) {
    const size = perPlayer >= 5 ? 54 : perPlayer >= 3 ? 50 : perPlayer === 2 ? 44 : 64;
    return { size, rowWidth: null };
  }
  // 4 joueurs et plus : billes sur la ligne du nom, tailles fixes
  if (perPlayer <= 3)
    return { size: perPlayer === 3 ? 40 : perPlayer === 2 ? 34 : 38, rowWidth: null };

  // 2 ou 3 joueurs : les billes ont leur ligne, aussi grosses que possible
  const inner = listWidth - CARD_PADDING;
  const fit = (/** @type {number} */ cols) =>
    Math.min(BALL_MAX, Math.floor((inner - (cols - 1) * BALL_GAP) / cols) - BUTTON_PADDING);
  let cols = perPlayer;
  let size = fit(cols);
  if (size < BALL_MIN_ONE_ROW) {
    cols = Math.ceil(perPlayer / 2);
    size = fit(cols);
  }
  return { size, rowWidth: cols * (size + BUTTON_PADDING) + (cols - 1) * BALL_GAP };
}

/**
 * Zoom sur les billes d'un joueur : grosses billes, et au-delà de 4 sur deux
 * lignes équilibrées (5 → 3 + 2, 7 → 4 + 3).
 * @param {number} count  nombre de billes du joueur
 * @param {number} width  largeur utile de la fenêtre, en px
 */
export function zoomLayout(count, width) {
  const cols = count > 4 ? Math.ceil(count / 2) : count;
  const fit = Math.floor((width - (cols - 1) * ZOOM_GAP) / cols) - BUTTON_PADDING;
  const size = Math.min(ZOOM_MAX, fit);
  return { size, rowWidth: cols * (size + BUTTON_PADDING) + (cols - 1) * ZOOM_GAP };
}

/** Plage de numéros d'un joueur (les billes de chacun se suivent) : « 1–5 », « 7 ». */
export const rangeOf = (/** @type {number[]} */ group) =>
  group.length > 1 ? `${group[0]}–${group[group.length - 1]}` : `${group[0]}`;
