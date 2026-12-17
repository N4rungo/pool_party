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

const ACTIONS = [
  '🎯 Direct',
  '🔓 Libre',
  '🔴 Rouge',
  '1️⃣ 1 bande',
  '2️⃣ 2 bandes',
  '3️⃣ 3 bandes',
  '↩️ Bande avant',
  '✋ Main gauche',
  '🌀 Casin'
];

test('répétitions par joueur, blocage, coup libre, victoire', async ({ page }) => {
  await page.goto('casin');
  await setNumber(page, 2, 1, 1); // X = 1 pour tous
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await btn(page, '+').nth(1).click(); // Bob : X = 2
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText('Alice 0 / 9')).toBeVisible();

  await btn(page, '🎯 Direct').click();
  await expect(btn(page, '🎯 Direct')).toBeDisabled(); // terminée pour Alice
  await expect(page.getByText('Alice 1 / 9')).toBeVisible();
  await btn(page, 'Suivant →').click();

  // Bob (X = 2) : pas deux fois la même action d'affilée
  await btn(page, '🎯 Direct').click();
  await expect(btn(page, '🎯 Direct')).toBeDisabled();
  await btn(page, '↺ Coup libre').click();
  await expect(btn(page, '🎯 Direct')).toBeEnabled();
  await btn(page, '🎯 Direct').click();
  await expect(page.getByText('Bob 1 / 9')).toBeVisible();
  await undoBtn(page).click();
  await expect(page.getByText('Bob 0 / 9')).toBeVisible();
  await btn(page, '🎯 Direct').click();
  await btn(page, 'Suivant →').click();

  for (const a of ACTIONS.slice(1)) await btn(page, a).click();
  await expect(page.getByRole('dialog')).toContainText('Alice');
  const [e] = await history(page);
  expect(e).toMatchObject({ gameId: 'casin', winners: ['Alice'], scores: { Alice: 9, Bob: 1 } });
});
