/**
 * Store Svelte sauvegardé dans localStorage : relu au chargement du module,
 * réécrit à chaque changement. Toutes les données de l'appli passent par ici
 * (historique, profils, match, partie en cours, progression RDS, réglages…).
 *
 * Règles, pour qu'une mise à jour de l'appli ne fasse jamais perdre de données :
 *   - le format écrit est du JSON simple : `JSON.stringify(valeur, replacer)` ;
 *   - au chargement, `validate` reçoit la valeur lue et renvoie celle à utiliser
 *     (nettoyée), ou `undefined` si elle est inutilisable : on prend alors
 *     `fallback()` ;
 *   - si la valeur lue est illisible ou a dû être nettoyée, le texte d'origine
 *     est copié une fois sous `<clé>_backup` avant d'être remplacé : rien
 *     n'est effacé sans trace ;
 *   - rien n'est réécrit au chargement, seulement quand la valeur change ;
 *   - un stockage indisponible (navigation privée, quota plein) ne fait
 *     jamais planter l'appli : la valeur reste en mémoire.
 */
import { writable } from 'svelte/store';

const hasStorage = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

/**
 * Lit une clé de localStorage, ou null (absente, ou stockage indisponible).
 * @param {string} key
 */
export function readStorage(key) {
  if (!hasStorage()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Écrit (ou efface, si `value` est null) une clé de localStorage.
 * @param {string} key
 * @param {string | null} value
 * @returns {boolean} false si le stockage a refusé (quota, navigation privée)
 */
export function writeStorage(key, value) {
  if (!hasStorage()) return false;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Garde une copie du texte d'origine, si aucune copie n'existe déjà. */
function backup(key, raw) {
  const backupKey = `${key}_backup`;
  if (readStorage(backupKey) === null) writeStorage(backupKey, raw);
}

/**
 * @template T
 * @param {string} key
 * @param {{
 *   fallback: () => T,
 *   validate?: (value: any) => T | undefined,
 *   replacer?: (key: string, value: any) => any,
 *   reviver?: (key: string, value: any) => any,
 *   isEmpty?: (value: T) => boolean,
 * }} options
 *   - fallback : valeur par défaut (clé absente ou inutilisable) ;
 *   - validate : nettoie la valeur lue ; `undefined` = inutilisable ;
 *   - replacer / reviver : passés à JSON.stringify / JSON.parse ;
 *   - isEmpty  : valeur qui efface la clé au lieu de l'écrire.
 * @returns {{ store: import('svelte/store').Writable<T>, loaded: T }}
 */
export function persisted(
  key,
  { fallback, validate = (v) => /** @type {T} */ (v), replacer, reviver, isEmpty = () => false }
) {
  const raw = readStorage(key);
  let initial = fallback();
  if (raw !== null) {
    let parsed;
    let readable = true;
    try {
      parsed = JSON.parse(raw, reviver);
    } catch {
      readable = false;
    }
    const value = readable ? validate(parsed) : undefined;
    if (value === undefined) {
      backup(key, raw);
    } else {
      initial = value;
      // Nettoyée (entrées illisibles retirées…) : on garde l'original.
      if (JSON.stringify(value, replacer) !== JSON.stringify(parsed, replacer)) backup(key, raw);
    }
  }

  const store = writable(initial);
  let first = true;
  store.subscribe((value) => {
    if (first) {
      first = false;
      return;
    }
    writeStorage(key, isEmpty(value) ? null : JSON.stringify(value, replacer));
  });
  return { store, loaded: initial };
}

// ── Validation ──────────────────────────────────────────────────────────────

/** Objet simple (ni tableau, ni null). */
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Lecture d'une propriété propre, indexée par un nom saisi par l'utilisateur.
 * `obj[nom]` lirait aussi les propriétés héritées : un joueur nommé
 * « constructor » ou « toString » obtiendrait une fonction au lieu de rien.
 * @param {Record<string, any> | null | undefined} obj
 * @param {string} key
 */
export function own(obj, key) {
  return obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined;
}
