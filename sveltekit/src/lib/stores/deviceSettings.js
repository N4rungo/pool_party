/**
 * Réglages liés à l'appareil, pendant les parties :
 *   - keepAwake : l'écran ne se met pas en veille ;
 *   - vibration : petite vibration à chaque action.
 * Les deux sont activés par défaut. Leur effet : #lib/native.js.
 *
 * Clé localStorage : 'pool_party_device'
 */
import { writable } from 'svelte/store';

const STORAGE_KEY = 'pool_party_device';
const DEFAULTS = { keepAwake: true, vibration: true };

function load() {
  if (typeof window === 'undefined') return { ...DEFAULTS };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULTS };
    return {
      keepAwake: typeof parsed.keepAwake === 'boolean' ? parsed.keepAwake : DEFAULTS.keepAwake,
      vibration: typeof parsed.vibration === 'boolean' ? parsed.vibration : DEFAULTS.vibration
    };
  } catch {
    return { ...DEFAULTS };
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

export const deviceSettings = {
  subscribe: _store.subscribe,
  /** @param {'keepAwake'|'vibration'} key @param {boolean} value */
  set(key, value) {
    _store.update((s) => ({ ...s, [key]: value }));
  }
};
