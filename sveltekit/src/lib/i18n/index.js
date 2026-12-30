import { browser } from '$app/env';
import { init, register, locale } from 'svelte-i18n';
import { readStorage, writeStorage } from '#lib/stores/persisted.js';

const STORAGE_KEY = 'pool_party_lang';
const SUPPORTED = ['fr', 'en'];
const FALLBACK = 'fr';

register('fr', () => import('./fr.json'));
register('en', () => import('./en.json'));

export function setupI18n() {
  const saved = browser ? readStorage(STORAGE_KEY) : null;
  const detected = browser ? (navigator.language || '').slice(0, 2) : null;
  const initial = SUPPORTED.includes(saved)
    ? saved
    : SUPPORTED.includes(detected)
      ? detected
      : FALLBACK;

  init({
    fallbackLocale: FALLBACK,
    initialLocale: initial
  });
}

export function setLang(lang) {
  if (!SUPPORTED.includes(lang)) return;
  locale.set(lang);
  if (browser) writeStorage(STORAGE_KEY, lang);
}

export function hasChosenLang() {
  if (!browser) return true;
  return readStorage(STORAGE_KEY) !== null;
}

export { locale };
