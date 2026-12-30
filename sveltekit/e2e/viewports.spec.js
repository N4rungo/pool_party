/**
 * Tailles d'écran : petit téléphone (320 px), téléphone courant (360 px),
 * tablette en portrait et en paysage. Sur chaque page, et dans chaque jeu
 * (réglages, puis partie au nombre maximum de joueurs) : rien ne déborde en
 * largeur, et l'en-tête de la partie reste à l'écran.
 */
import { test, expect, setupMax, expectNoHorizontalOverflow } from './fixtures.js';
import { GAMES } from '../src/lib/games.js';

const VIEWPORTS = [
  { name: 'petit téléphone', width: 320, height: 568 },
  { name: 'téléphone', width: 360, height: 740 },
  { name: 'tablette', width: 800, height: 1280 },
  { name: 'tablette paysage', width: 1280, height: 800 }
];
const PAGES = ['', 'players', 'stats', 'settings', 'privacy'];

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name} (${vp.width} px)`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('pages de l’appli', async ({ page }) => {
      for (const path of PAGES) {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        await expectNoHorizontalOverflow(page);
      }
    });

    for (const game of GAMES) {
      test(`${game.id} : réglages et partie`, async ({ page }) => {
        await page.goto(game.id);
        await expectNoHorizontalOverflow(page);
        await setupMax(page, game.id);
        await expect(page.locator('.game-layout')).toBeVisible();
        await expectNoHorizontalOverflow(page);
        // annuler, accueil : l'en-tête reste à l'écran
        await expect(page.getByRole('button', { name: 'Accueil' })).toBeInViewport();
      });
    }
  });
}
