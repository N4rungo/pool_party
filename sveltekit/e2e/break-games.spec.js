// 14-1 continu et carambole : score cible par joueur, comptage par breaks.
import {
  test,
  expect,
  history,
  btn,
  switchAfter,
  addGuests,
  setNumber,
  undoBtn
} from './fixtures.js';

const plus = (page) => btn(page, '+');
const minus = (page) => btn(page, '−');
const tap = async (page, n) => {
  for (let i = 0; i < n; i++) await plus(page).click();
};

/**
 * Setup en 3 étapes : cible commune réglée à `target`, puis cible de Bob
 * augmentée d'un cran.
 */
async function start(page, id, { defaultTarget, target, step }) {
  await page.goto(id);
  await setNumber(page, defaultTarget, target, 1, step);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await expect(page.getByText('Récapitulatif')).toBeVisible();
  await btn(page, '+').nth(1).click(); // cible de Bob + 1 cran
  await expect(page.getByText(String(target + step), { exact: true })).toBeVisible();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText('Tour de Alice').first()).toBeVisible();
}

test.describe('straightpool', () => {
  test('breaks, correction, faute, victoire à la cible', async ({ page }) => {
    await start(page, 'straightpool', { defaultTarget: 50, target: 10, step: 10 });
    await expect(page.getByText('0 / 10')).toBeVisible();
    await expect(page.getByText('0 / 20')).toBeVisible();
    await expect(minus(page)).toBeDisabled();

    await tap(page, 3);
    await minus(page).click(); // correction : break 2
    await expect(page.getByText('2 / 10')).toBeVisible();
    await btn(page, 'Suivant →').click();
    await expect(page.getByText('Tour de Bob').first()).toBeVisible();

    await tap(page, 2);
    await btn(page, '⚠️ Faute').click(); // −1, meilleur break 1
    await expect(page.getByText('1 / 20')).toBeVisible();
    await expect(page.getByText('Tour de Alice').first()).toBeVisible();

    // annuler puis refaire la faute
    await undoBtn(page).click();
    await expect(page.getByText('2 / 20')).toBeVisible();
    await btn(page, '⚠️ Faute').click();

    await tap(page, 8);
    await expect(page.getByRole('dialog')).toContainText('Alice');
    const [e] = await history(page);
    expect(e).toMatchObject({
      gameId: 'straightpool',
      winners: ['Alice'],
      scores: { Alice: 10, Bob: 1 },
      extras: { Alice: { breakMax: 8 }, Bob: { breakMax: 1 } }
    });
  });
});

test.describe('carom', () => {
  test('breaks, correction, victoire à la cible', async ({ page }) => {
    await start(page, 'carom', { defaultTarget: 20, target: 5, step: 5 });
    await expect(page.getByText('0 / 5')).toBeVisible();
    await expect(page.getByText('0 / 10')).toBeVisible();

    await tap(page, 2);
    await minus(page).click();
    await btn(page, 'Suivant →').click();
    await tap(page, 3);
    await expect(page.getByText('3 / 10')).toBeVisible();
    await btn(page, 'Suivant →').click();
    await tap(page, 4);
    await expect(page.getByRole('dialog')).toContainText('Alice');
    const [e] = await history(page);
    expect(e).toMatchObject({
      gameId: 'carom',
      winners: ['Alice'],
      scores: { Alice: 5, Bob: 3 },
      extras: { Alice: { breakMax: 4 }, Bob: { breakMax: 3 } }
    });
  });
});
