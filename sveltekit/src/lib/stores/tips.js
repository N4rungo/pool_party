/**
 * Astuces de début de partie (« Bon à savoir ») : la liste des jeux pour
 * lesquels on a coché « Ne plus afficher ce message ».
 * Le RDS a sa propre introduction, par profil (voir rds.js).
 *
 * Clé localStorage : 'pool_party_tips_hidden'
 */
import { get, writable } from 'svelte/store';

const STORAGE_KEY = 'pool_party_tips_hidden';

function load() {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

const _store = writable(load());
_store.subscribe((value) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* stockage indisponible : on ignore */
  }
});

/** Les astuces de ce jeu sont-elles masquées au lancement ? */
export function tipsHidden(gameId) {
  return get(_store).includes(gameId);
}

/** Masque (ou réaffiche) les astuces de ce jeu au lancement. */
export function setTipsHidden(gameId, hidden) {
  _store.update((ids) => {
    const rest = ids.filter((id) => id !== gameId);
    return hidden ? [...rest, gameId] : rest;
  });
}

// Déjà montrées pendant cette visite : pas à chaque « Rejouer ».
const shownThisVisit = new Set();

/**
 * Faut-il ouvrir les astuces au début de la partie ? Oui la première fois
 * de la visite, sauf si elles sont masquées. Marque le jeu comme vu.
 */
export function shouldShowTips(gameId) {
  if (tipsHidden(gameId) || shownThisVisit.has(gameId)) return false;
  shownThisVisit.add(gameId);
  return true;
}
