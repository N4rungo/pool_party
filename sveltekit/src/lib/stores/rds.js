/**
 * RDS progress store — persistance de la progression d'entraînement RDS.
 *
 * Clé localStorage : 'pool_party_rds_progress'
 * Structure : { [profileId]: { lastLevel: number, maxLevel: number, hideIntro?: boolean } }
 *
 * Les joueurs invités (profileId = null) ne sont jamais persistés : leur
 * progression vit uniquement en mémoire le temps de la session.
 */

import { get } from 'svelte/store';
import { persisted, isObject, own } from './persisted.js';

const STORAGE_KEY = 'pool_party_rds_progress';

/** @type {{ store: import('svelte/store').Writable<Record<string, any>> }} */
const { store: _store } = persisted(STORAGE_KEY, {
  fallback: () => ({}),
  validate: (v) =>
    isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, p]) => isObject(p))) : undefined
});

export const rdsProgressStore = _store;

/**
 * Retourne la progression sauvegardée d'un profil, ou null.
 * @param {string|null} profileId
 */
export function getProgress(profileId) {
  if (!profileId) return null;
  return own(get(_store), profileId) ?? null;
}

/**
 * Sauvegarde la progression d'un profil (pas d'effet pour un invité).
 * Fusionne avec l'entrée existante (ne touche pas à hideIntro).
 * @param {string|null} profileId
 * @param {{ lastLevel: number, maxLevel: number }} progress
 */
export function saveProgress(profileId, progress) {
  if (!profileId) return;
  _store.update((all) => ({ ...all, [profileId]: { ...own(all, profileId), ...progress } }));
}

/**
 * Indique si le message d'introduction (règles générales) doit être masqué
 * pour ce profil. Toujours false pour un invité (rien n'est persisté).
 * @param {string|null} profileId
 */
export function getHideIntro(profileId) {
  if (!profileId) return false;
  return !!own(get(_store), profileId)?.hideIntro;
}

/**
 * Mémorise que le message d'introduction ne doit plus être affiché pour ce
 * profil (pas d'effet pour un invité).
 * @param {string|null} profileId
 */
export function setHideIntro(profileId, value) {
  if (!profileId) return;
  _store.update((all) => ({ ...all, [profileId]: { ...own(all, profileId), hideIntro: value } }));
}

/**
 * Supprime la progression d'un profil (utile si le profil est supprimé).
 * @param {string} profileId
 */
export function deleteProgress(profileId) {
  _store.update((all) => {
    return Object.fromEntries(Object.entries(all).filter(([id]) => id !== profileId));
  });
}
