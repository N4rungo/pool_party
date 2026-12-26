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

// « Rejouer », partie suivante d'un match, reprise d'une sauvegarde : ce
// n'est pas un lancement depuis la configuration, pas d'astuces. Posé par
// la session (gameSession), lu par l'écran de partie (GameLayout).
let skipNext = false;

/** Le prochain écran de partie n'ouvre pas les astuces. */
export function skipNextTips(skip = true) {
  skipNext = skip;
}

/** Faut-il ouvrir les astuces au lancement de la partie ? */
export function shouldShowTips(gameId) {
  const skip = skipNext;
  skipNext = false;
  return !skip && !tipsHidden(gameId);
}
