/**
 * Fonctions « appareil » : écran allumé et vibration.
 *
 * Aujourd'hui : les API du navigateur (Screen Wake Lock, Vibration), qui
 * marchent dans la PWA (Chrome Android ; iPhone : écran allumé seulement).
 * Dans l'appli Android, des modules Capacitor prendront le relais, ici même :
 * le reste de l'appli n'appelle que ces deux fonctions.
 *
 * Les réglages de l'utilisateur sont respectés : #lib/stores/deviceSettings.js.
 */
import { get } from 'svelte/store';
import { deviceSettings } from '#lib/stores/deviceSettings.js';

/** @type {WakeLockSentinel|null} */
let lock = null;
let wanted = false;

async function acquire() {
  if (!wanted || lock || document.visibilityState !== 'visible') return;
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    // Relâché entre-temps (fin de partie pendant la demande) : on rend la main.
    if (!wanted) {
      sentinel.release();
      return;
    }
    lock = sentinel;
    sentinel.addEventListener('release', () => {
      if (lock === sentinel) lock = null;
    });
  } catch {
    // Refusé (économie de batterie, onglet en arrière-plan…) : sans gravité.
    lock = null;
  }
}

// Le navigateur relâche le verrou quand l'appli passe en arrière-plan :
// on le reprend à son retour.
function onVisibilityChange() {
  if (document.visibilityState === 'visible') acquire();
}

/**
 * Garde l'écran allumé (true) ou le laisse se mettre en veille (false).
 * Sans effet si le réglage « Écran toujours allumé » est désactivé.
 * @param {boolean} on
 */
export function keepScreenOn(on) {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  wanted = on && get(deviceSettings).keepAwake;
  if (wanted) {
    document.addEventListener('visibilitychange', onVisibilityChange);
    acquire();
  } else {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    lock?.release();
    lock = null;
  }
}

/** Durées de vibration (ms) : un appui, une victoire. */
export const VIBRATION = { tap: 12, win: [40, 60, 40, 60, 80] };

/**
 * Petite vibration, si le réglage « Vibration » est activé.
 * @param {number|number[]} [pattern]
 */
export function vibrate(pattern = VIBRATION.tap) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  if (!get(deviceSettings).vibration) return;
  navigator.vibrate(pattern);
}
