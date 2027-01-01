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
  await page.locator('.fb-validate').click();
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

test('le bouton de validation annonce ce qui va se passer', async ({ page }) => {
  await page.goto('fiveball');
  await setNumber(page, 51, 21, 1, 10);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const validate = page.locator('.fb-validate');

  await expect(validate).toHaveText('⏩ Passer le tour');
  await ball(page, 'Bleue (6)').click();
  await expect(validate).toHaveText('⏩ Passer le tour');
  await ball(page, 'Verte (1)').click();
  await expect(validate).toHaveText('❌ Engagement raté : tour passé');
  await ball(page, 'Rouge (2)').click();
  await expect(validate).toHaveText('✅ Valider −9 pts');
  await ball(page, 'Jaune (4)').click(); // 21 − 13 = 8
  await expect(validate).toHaveText('✅ Valider −13 pts');
  await validate.click();

  // Bob : 21 − 13 − 6 = 2 → bust
  await play(page, 'Rouge (2)', 'Bleue (6)', 'Verte (1)', 'Blanche (4)');
  // Alice, reste 8
  await ball(page, 'Rouge (2)').click();
  await ball(page, 'Verte (1)').click();
  await expect(validate).toHaveText('✅ Valider −3 pts');
  await ball(page, 'Bleue (6)').click(); // 9 : resterait −1
  await expect(validate).toHaveText('🚫 Score interdit : tour annulé');
  await ball(page, 'Verte (1)').click(); // 8 : 0 pile
  await expect(validate).toHaveText('🏆 Valider la victoire');
});

test('match à 2 : la casse alterne, chacun garde sa bille', async ({ page }) => {
  await page.goto('fiveball');
  await setNumber(page, 51, 21, 1, 10);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  // ordre aléatoire laissé actif : c'est le cas qui alternait mal
  await switchAfter(page, 'Mode match').click();
  await btn(page, '🏆 Lancer le match !').click();

  /** Qui casse, et avec quelle bille. */
  const opening = async () => {
    const turn = await page
      .getByText(/Tour de (Alice|Bob)/)
      .first()
      .innerText();
    const who = turn.includes('Alice') ? 'Alice' : 'Bob';
    const cue = (await ball(page, 'Blanche (4)').isDisabled()) ? 'white' : 'yellow';
    return { who, cue };
  };

  // Celui qui casse gagne chaque partie (21 = 13 + 8) : 1-0, 1-1, puis la belle.
  const games = [];
  for (let n = 1; n <= 3; n++) {
    const o = await opening();
    games.push(o);
    const other = o.cue === 'white' ? 'Jaune (4)' : 'Blanche (4)';
    await play(page, 'Rouge (2)', 'Bleue (6)', other, 'Verte (1)'); // −13
    await play(page); // l'adversaire passe
    await play(page, 'Rouge (2)', 'Bleue (6)'); // −8 : 0 pile
    if (n < 3) {
      await expect(page.getByText(`Partie ${n}/3 terminée`)).toBeVisible();
      await btn(page, 'Partie suivante →').click();
    }
  }
  const [g1, g2, g3] = games;
  expect(g2.who).not.toBe(g1.who);
  expect(g3.who).toBe(g1.who);
  // la bille suit le joueur, pas la casse
  expect(g1.cue).toBe('white');
  expect(g2.cue).toBe('yellow');
  expect(g3.cue).toBe('white');
});
