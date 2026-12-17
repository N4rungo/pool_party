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

const ball = (page, name) => btn(page, name);
const play = async (page, ...balls) => {
  for (const b of balls) await ball(page, b).click();
  await btn(page, 'Valider le tour →').click();
};
const score = (page, name, n, target = 21) =>
  expect(page.getByText(new RegExp(`${name} ${n}/ ${target}`))).toBeVisible();

test('engagement, cue ball alternée, bust, victoire à 0 pile', async ({ page }) => {
  await page.goto('fiveball');
  await setNumber(page, 51, 21, 1, 10);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();

  // Tour 1 (blanche) : engagement raté sans la rouge
  await expect(ball(page, 'Blanche (4)')).toBeDisabled();
  await play(page, 'Bleue (6)', 'Verte (1)');
  await score(page, 'Alice', 21);

  // Tour 2 (jaune) : Bob marque 8
  await expect(ball(page, 'Jaune (4)')).toBeDisabled();
  await expect(ball(page, 'Blanche (4)')).toBeEnabled();
  await play(page, 'Rouge (2)', 'Bleue (6)');
  await score(page, 'Bob', 13);

  // Tour 3 : Alice marque 12 (reste 9)
  await play(page, 'Rouge (2)', 'Bleue (6)', 'Jaune (4)');
  await score(page, 'Alice', 9);

  // Tour 4 : Bob ferait 13 − 9 = 4 → bust, score inchangé
  await play(page, 'Rouge (2)', 'Bleue (6)', 'Verte (1)');
  await score(page, 'Bob', 13);

  // annuler / refaire le bust
  await undoBtn(page).click();
  await expect(page.getByText(/Tour de Bob/).first()).toBeVisible();
  await play(page, 'Rouge (2)', 'Bleue (6)', 'Verte (1)');

  // Tour 5 : Alice termine à 0 pile
  await play(page, 'Bleue (6)', 'Rouge (2)', 'Verte (1)');
  await expect(page.getByRole('dialog')).toContainText('Alice');
  const [e] = await history(page);
  expect(e).toMatchObject({
    gameId: 'fiveball',
    winners: ['Alice'],
    scores: { Alice: 0, Bob: 13 }
  });
});
