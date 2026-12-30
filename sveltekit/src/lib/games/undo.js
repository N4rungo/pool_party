/**
 * Annulation (bouton « ↩ Annuler »), commune à tous les jeux.
 *
 * Avant chaque coup, le jeu range dans `state.history` une copie des champs
 * qui peuvent changer ; annuler remet la dernière copie. Les copies sont du
 * JSON : indépendantes de l'état (rien ne peut les modifier après coup) et
 * enregistrées telles quelles avec la partie en cours.
 *
 *   const { record, undo } = undoable(['players', 'currentIndex']);
 *   return { ...state, players, history: record(state) };   // dans un coup
 *   export { undo };
 *
 * (Le RDS, joué tentative par tentative, a sa propre limite.)
 */

/** Nombre de coups que l'on peut annuler, le même dans tous les jeux. */
export const UNDO_DEPTH = 10;

/** Ajoute une copie à l'historique, en oubliant la plus ancienne au-delà de UNDO_DEPTH. */
export function pushHistory(history, snapshot) {
  return [...history, snapshot].slice(-UNDO_DEPTH);
}

const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));

/**
 * @param {string[]} keys champs de l'état à copier avant chaque coup
 * @param {object} [options]
 * @param {(state: any) => object} [options.encode] copie sur mesure (par
 *   défaut : les champs `keys`), pour ce que JSON ne sait pas écrire (Set…)
 * @param {(snapshot: any) => object} [options.decode] inverse de `encode`
 * @param {object} [options.reset] champs remis à cette valeur en annulant
 *   (une sélection en cours, par exemple)
 */
export function undoable(keys, { encode, decode, reset } = {}) {
  /** Historique avec la copie de l'état d'avant le coup. */
  function record(state) {
    return pushHistory(state.history, JSON.stringify(encode ? encode(state) : pick(state, keys)));
  }

  /** L'état d'avant le dernier coup (le même état s'il n'y a rien à annuler). */
  function undo(state) {
    if (!state.history.length) return state;
    const last = state.history[state.history.length - 1];
    // Avant la 1.6.27, le pool, le 9-ball et le Chicago gardaient des objets.
    const snapshot = typeof last === 'string' ? JSON.parse(last) : last;
    return {
      ...state,
      ...(decode ? decode(snapshot) : pick(snapshot, keys)),
      ...reset,
      history: state.history.slice(0, -1)
    };
  }

  return { record, undo };
}
