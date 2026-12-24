// Nombre de joueurs : au-delà du maximum recommandé (filtre de l'accueil),
// on peut jouer jusqu'à 16, avec un avertissement, et le joueur actif
// reste à l'écran même quand la liste dépasse.
import { test, expect, btn } from './fixtures.js';

const HINT = /Recommandé jusqu'à 6 joueurs/;

test('au-delà du recommandé : avertissement, jusqu’à 16', async ({ page }) => {
  await page.goto('fiveball');
  const plus = btn(page, '+').first();
  for (let n = 2; n < 6; n++) await plus.click();
  await expect(page.getByText(HINT)).toBeHidden();
  await plus.click(); // 7
  await expect(page.getByText(HINT)).toBeVisible();
  while (await plus.isEnabled()) await plus.click();
  await expect(page.locator('.popup-box').getByText('16', { exact: true })).toBeVisible();
});

test('à 16 joueurs, le joueur dont c’est le tour reste visible', async ({ page }) => {
  await page.goto('straightpool');
  const plus = btn(page, '+').first();
  while (await plus.isEnabled()) await plus.click();
  await btn(page, 'Suivant →').click();
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const next = page.locator('.game-layout-footer').getByRole('button', { name: 'Suivant →' });
  for (let turn = 1; turn <= 12; turn++) {
    await next.click();
    const active = page.locator('[aria-current="true"]');
    // défilement doux : on attend qu'il soit au-dessus de la barre d'actions
    await expect
      .poll(async () => {
        const [a, f] = await Promise.all([
          active.boundingBox(),
          page.locator('.game-layout-footer').boundingBox()
        ]);
        return a.y >= 0 && a.y + a.height <= f.y + 1;
      })
      .toBe(true);
  }
});
