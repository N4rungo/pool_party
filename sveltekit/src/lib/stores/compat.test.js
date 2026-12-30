// @vitest-environment jsdom
// Compatibilité entre versions : les données écrites par une version publiée
// (compat/v<version>.json, relevées par e2e/compat-fixture.spec.js) doivent
// être relues telles quelles par la version actuelle. Si un test échoue ici,
// une mise à jour ferait perdre des données aux joueurs : il faut une
// migration, pas une modification de ces fichiers (voir compat/README.md).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { get } from 'svelte/store';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

vi.mock('$app/env', () => ({ browser: true }));

const dir = join(dirname(fileURLToPath(import.meta.url)), 'compat');
const versions = readdirSync(dir)
  .filter((f) => /^v[\d.]+\.json$/.test(f))
  .map((f) => [f.slice(1, -5), JSON.parse(readFileSync(join(dir, f), 'utf8'))]);

const snapshot = () =>
  Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));

describe.each(versions)('données de la version %s', (_version, data) => {
  const json = (key) => JSON.parse(data[key]);

  beforeEach(() => {
    localStorage.clear();
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    vi.resetModules();
  });

  it('couvre toutes les clés de l’appli', () => {
    expect(Object.keys(data).sort()).toEqual(
      [
        'pool_party_device',
        'pool_party_favorites',
        'pool_party_history',
        'pool_party_lang',
        'pool_party_match',
        'pool_party_profiles',
        'pool_party_rds_progress',
        'pool_party_saved_game',
        'pool_party_theme',
        'pool_party_tips_hidden'
      ].sort()
    );
  });

  it('chaque store relit ses données à l’identique', async () => {
    const { historyStore } = await import('./history.js');
    const { profilesStore } = await import('./profiles.js');
    const { matchStore } = await import('./match.js');
    const { rdsProgressStore } = await import('./rds.js');
    const { savedGameStore } = await import('./savedGame.js');
    const { favorites } = await import('./favorites.js');
    const { tipsHidden } = await import('./tips.js');
    const { deviceSettings } = await import('./deviceSettings.js');
    const { themeStore } = await import('./theme.js');

    expect(get(historyStore)).toEqual(json('pool_party_history'));
    expect(get(profilesStore)).toEqual(json('pool_party_profiles'));
    expect(get(matchStore)).toEqual(json('pool_party_match'));
    expect(get(rdsProgressStore)).toEqual(json('pool_party_rds_progress'));
    expect(get(savedGameStore)).toEqual(json('pool_party_saved_game'));
    expect(get(favorites)).toEqual(json('pool_party_favorites'));
    for (const id of json('pool_party_tips_hidden')) expect(tipsHidden(id)).toBe(true);
    expect(get(deviceSettings)).toEqual(json('pool_party_device'));
    expect(get(themeStore)).toBe(data.pool_party_theme);
  });

  it('le chargement ne réécrit rien et ne fait pas de copie de secours', async () => {
    const before = snapshot();
    for (const m of [
      'history',
      'profiles',
      'match',
      'rds',
      'savedGame',
      'favorites',
      'tips',
      'deviceSettings',
      'theme'
    ])
      await import(`./${m}.js`);
    expect(snapshot()).toEqual(before);
  });

  it('les statistiques se calculent sur ces données', async () => {
    const { globalStats, playedGameIds } = await import('#lib/utils/stats.js');
    const history = json('pool_party_history');
    for (const p of json('pool_party_profiles')) {
      const s = globalStats(history, p.id);
      expect(s.played).toBeGreaterThan(0);
      expect(s.won + s.lost).toBe(s.played);
      expect(playedGameIds(history, p.id).length).toBeGreaterThan(0);
    }
  });

  it('la partie en cours peut être reprise', async () => {
    const { getSavedGame } = await import('./savedGame.js');
    const saved = json('pool_party_saved_game');
    expect(getSavedGame(saved.gameId)?.data).toEqual(saved.data);
  });
});
