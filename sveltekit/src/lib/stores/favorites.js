import { persisted } from './persisted.js';

const STORAGE_KEY = 'pool_party_favorites';

function createFavorites() {
  const { store } = persisted(STORAGE_KEY, {
    fallback: () => [],
    validate: (v) => (Array.isArray(v) ? v.filter((id) => typeof id === 'string') : undefined)
  });
  return {
    subscribe: store.subscribe,
    toggle(gameId) {
      store.update((ids) =>
        ids.includes(gameId) ? ids.filter((id) => id !== gameId) : [...ids, gameId]
      );
    }
  };
}

export const favorites = createFavorites();
