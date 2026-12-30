/**
 * Compatibilité entre versions, dans l'appli complète : on démarre sur les
 * données laissées par une version publiée (src/lib/stores/compat/) et on
 * vérifie que tout est là : partie à reprendre, match, statistiques,
 * progression RDS, réglages. Voir src/lib/stores/compat/README.md.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, btn } from './fixtures.js';

const dir = new URL('../src/lib/stores/compat/', import.meta.url);
const versions = readdirSync(dir)
  .filter((f) => /^v[\d.]+\.json$/.test(f))
  .map((f) => [f.slice(1, -5), JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]);

for (const [version, data] of versions) {
  test.describe(`données de la version ${version}`, () => {
    const json = (key) => JSON.parse(data[key]);

    test.beforeEach(async ({ page }) => {
      // posées une seule fois : ensuite l'appli lit et écrit normalement
      await page.addInitScript((data) => {
        if (sessionStorage.getItem('compat_seeded')) return;
        localStorage.clear();
        for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
        sessionStorage.setItem('compat_seeded', '1');
      }, data);
    });

    test('accueil, reprise de la partie du match, puis fin de la partie', async ({ page }) => {
      const saved = json('pool_party_saved_game');
      const match = json('pool_party_match');
      await page.goto('');
      await expect(page.getByText('Partie en cours')).toBeVisible();
      await expect(page.getByText(saved.players.join(', '))).toBeVisible();
      await expect(page.getByRole('button', { name: 'Retirer des favoris' })).toBeVisible();
      await page.getByText('Reprendre').click();
      await expect(page.getByText('▶ Partie reprise')).toBeVisible();
      await btn(page, 'Infos match').click();
      await expect(
        page.getByText(`Partie ${match.currentGame} / ${match.totalGames}`)
      ).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Bob a 4 points et la main : il finit la partie
      for (let i = 0; i < 6; i++) await btn(page, '+').click();
      await expect(
        page.getByText(`Partie ${match.currentGame}/${match.totalGames} terminée`)
      ).toBeVisible();
      const m = await page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_match')));
      expect(m.results).toHaveLength(match.results.length + 1);
      const h = await page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_history')));
      expect(h.slice(0, -1)).toEqual(json('pool_party_history'));
    });

    test('statistiques, profils et progression RDS', async ({ page }) => {
      const [alice] = json('pool_party_profiles');
      await page.goto('stats');
      await expect(btn(page, /Bob 1 victoire/)).toBeVisible();
      await btn(page, /Alice/).click();
      await expect(page.getByText('Parties', { exact: true }).first()).toBeVisible();
      const rds = json('pool_party_rds_progress')[alice.id];
      await expect(
        page.getByText(new RegExp(`RDS.*${rds.maxLevel}|${rds.maxLevel}.*RDS`)).first()
      ).toBeVisible();
    });

    test('réglages : thème et vibration conservés', async ({ page }) => {
      await page.goto('settings');
      const pool = () =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--color-pool').trim()
        );
      await expect.poll(pool).toBe('#1252a0');
      const device = json('pool_party_device');
      await expect(page.getByRole('switch', { name: 'Vibration' })).toHaveAttribute(
        'aria-checked',
        String(device.vibration)
      );
    });
  });
}
