import { test, expect, history, btn, addGuests, undoBtn } from './fixtures.js';
import { setupMax } from './fixtures.js';

const ball = (page, n) => btn(page, `Bille ${n}`);
const pocket = async (page, ...balls) => {
  for (const n of balls) await ball(page, n).click();
};

test('3 joueurs : faute avec choix des billes, élimination, fin de partie', async ({ page }) => {
  await page.goto('cutthroat');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Carl']);
  await btn(page, 'Suivant →').click();
  // Répartition : Alice 1-5, Bob 6-10, Carl 11-15 ; coins : 11, 6, 1
  await expect(page.getByText('Formation du triangle')).toBeVisible();
  await btn(page, '🎱 Lancer la partie !').click();

  await pocket(page, 1, 2, 6);
  await expect(ball(page, 2)).toBeDisabled();

  // Faute de Carl : une bille remise en jeu pour chaque adversaire
  await btn(page, '⚠️ Faute').click();
  await page.getByRole('dialog').getByRole('button', { name: /Carl/ }).click();
  const pick = page.getByRole('dialog');
  await expect(pick.getByRole('heading')).toHaveText('Faute de Carl');
  await expect(pick.getByRole('button', { name: 'Valider' })).toBeDisabled();
  await pick.getByRole('button', { name: 'Bille 2', exact: true }).click();
  await pick.getByRole('button', { name: 'Bille 6', exact: true }).click();
  await pick.getByRole('button', { name: 'Valider' }).click();
  // récapitulatif de la faute
  const recap = page.getByRole('dialog');
  await expect(recap).toContainText('Remise en jeu des billes');
  await expect(recap).toContainText('Alice');
  await expect(recap).toContainText('Bob');
  await recap.getByRole('button', { name: 'OK' }).click();
  await expect(recap).toBeHidden();
  await expect(ball(page, 2)).toBeEnabled();
  await expect(ball(page, 6)).toBeEnabled();
  await expect(ball(page, 1)).toBeDisabled();

  await undoBtn(page).click();
  await expect(ball(page, 2)).toBeDisabled();
  await expect(ball(page, 6)).toBeDisabled();

  await pocket(page, 3, 4, 5);
  await expect(page.getByText('Éliminé', { exact: false }).first()).toBeVisible();
  await pocket(page, 7, 8, 9, 11, 12, 13, 14);
  // Bob et Carl n'ont plus qu'une bille : la faute est désactivée
  await expect(btn(page, '⚠️ Faute')).toBeDisabled();

  await pocket(page, 10);
  await expect(page.getByRole('dialog')).toContainText('Carl');
  const [e] = await history(page);
  expect(e).toMatchObject({ gameId: 'cutthroat', winners: ['Carl'] });
});

test('2 joueurs : la 8 est retirée', async ({ page }) => {
  await page.goto('cutthroat');
  await btn(page, '−').click();
  await btn(page, 'Suivant →').click();
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(ball(page, 7)).toBeVisible();
  await expect(ball(page, 8)).toHaveCount(0);
  await expect(ball(page, 9)).toBeVisible();
});

test('rappel des coins du triangle, jusqu’à la première bille empochée', async ({ page }) => {
  await page.goto('cutthroat');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Carl']);
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const reminder = page.locator('.ct-corners-reminder');
  await expect(reminder).toContainText('Coins du triangle');
  await expect(reminder.getByRole('img')).toHaveCount(3);
  await ball(page, 1).click();
  await expect(reminder).toHaveCount(0);
  // annuler : plus rien d'empoché, le rappel revient
  await undoBtn(page).click();
  await expect(reminder).toBeVisible();
});

test('zoom : toucher le nom affiche les billes du joueur en grand', async ({ page }) => {
  await page.goto('cutthroat');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Carl']);
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();

  await btn(page, 'Voir les billes de Bob en grand').click();
  const zoom = page.getByRole('dialog');
  await expect(zoom.getByRole('heading')).toContainText('Bob');
  for (const n of [6, 7, 8, 9, 10])
    await expect(zoom.getByRole('button', { name: `Bille ${n}` })).toBeVisible();
  await expect(zoom.getByRole('button', { name: 'Bille 1', exact: true })).toHaveCount(0);
  // toucher une bille l'empoche et ferme le zoom
  await zoom.getByRole('button', { name: 'Bille 7' }).click();
  await expect(zoom).toBeHidden();
  await expect(ball(page, 7)).toBeDisabled();
});

// Tablette : 3 colonnes dès 5 joueurs. La mise en page « 2 colonnes » du
// téléphone (6 joueurs et plus) ne doit pas déborder sur la tablette.
test.describe('tablette', () => {
  test.use({ viewport: { width: 800, height: 1280 } });
  test('15 joueurs : 3 colonnes', async ({ page }) => {
    await setupMax(page, 'cutthroat');
    const cols = await page
      .locator('.ct-players')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(cols).toBe(3);
  });
});
