/**
 * Réglages liés à l'appareil, pendant les parties :
 *   - keepAwake : l'écran ne se met pas en veille ;
 *   - vibration : petite vibration à chaque action.
 * Les deux sont activés par défaut. Leur effet : #lib/native.js.
 *
 * Clé localStorage : 'pool_party_device'
 */
import { persisted, isObject } from './persisted.js';

const STORAGE_KEY = 'pool_party_device';
const DEFAULTS = { keepAwake: true, vibration: true };
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

const { store: _store } = persisted(STORAGE_KEY, {
  fallback: () => ({ ...DEFAULTS }),
  validate: (v) =>
    isObject(v)
      ? {
          keepAwake: bool(v.keepAwake, DEFAULTS.keepAwake),
          vibration: bool(v.vibration, DEFAULTS.vibration)
        }
      : undefined
});

export const deviceSettings = {
  subscribe: _store.subscribe,
  /** @param {'keepAwake'|'vibration'} key @param {boolean} value */
  set(key, value) {
    _store.update((s) => ({ ...s, [key]: value }));
  }
};
