/**
 * SvelteKit 3 type les chemins : `asset('assets/bille_8.png')` est vérifié
 * contre le contenu de static/. Pour un nom calculé (`bille_${n}.png`), ce
 * helper fait la même chose sans vérification statique. Les tests
 * (games.test.js, e2e) s'assurent que les fichiers existent.
 */
import { asset } from '$app/paths';

/** Fichier de static/ dont le nom est calculé. */
export const dynamicAsset = (/** @type {string} */ file) =>
  asset(/** @type {import('$app/types').AssetPath} */ (file));
