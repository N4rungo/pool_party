// Nombre de joueurs : au-delà du maximum recommandé (filtre de l'accueil),
// on peut jouer jusqu'à 15 (les billes d'un triangle), avec un avertissement, et le joueur actif
// reste à l'écran même quand la liste dépasse.
import { test, expect, btn } from './fixtures.js';

const HINT = /Recommandé jusqu'à 6 joueurs/;

test('au-delà du recommandé : avertissement, jusqu’à 15', async ({ page }) => {
  await page.goto('fiveball');
  const plus = btn(page, '+').first();
  for (let n = 2; n < 6; n++) await plus.click();
  await expect(page.getByText(HINT)).toBeHidden();
  await plus.click(); // 7
  await expect(page.getByText(HINT)).toBeVisible();
  while (await plus.isEnabled()) await plus.click();
  await expect(page.locator('.popup-box').getByText('15', { exact: true })).toBeVisible();
});

test('à 15 joueurs, le joueur dont c’est le tour reste visible', async ({ page }) => {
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

test('Snooker à 15 joueurs : les billes restent à l’écran', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('snooker');
  const plus = btn(page, '+').first();
  while (await plus.isEnabled()) await plus.click();
  await btn(page, 'Suivant →').click();
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const red = page.getByRole('button', { name: /^Rouge\b/ });
  await expect(red).toBeInViewport({ ratio: 1 });
  await red.click();
  // phase couleur : les 6 couleurs, toutes visibles
  for (const c of ['Jaune', 'Verte', 'Marron', 'Bleue', 'Rose', 'Noire']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${c}\\b`) })).toBeInViewport({
      ratio: 1
    });
  }
});
