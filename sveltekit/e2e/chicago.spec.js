import { test, expect, history, btn, addGuests, undoBtn, switchAfter } from './fixtures.js';

const ball = (page, n) => btn(page, `Bille ${n}`);

/** Lance une partie Alice / Bob et renvoie [premier joueur, second]. */
async function start(page, { lost = false } = {}) {
  await page.goto('chicago');
  await addGuests(page, ['Alice', 'Bob']);
  if (lost) await btn(page, '❌ Perdue').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const toast = page.getByText(/commence\s!/);
  await expect(toast).toBeVisible();
  const first = (await toast.innerText()).includes('Alice') ? 'Alice' : 'Bob';
  return [first, first === 'Alice' ? 'Bob' : 'Alice'];
}

const pocket = async (page, ...balls) => {
  for (const n of balls) await ball(page, n).click();
};

test('victoire à 61 points', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 15, 14, 13, 12);
  await expect(page.getByText(`${first} 54 / 61`)).toBeVisible();
  await pocket(page, 7);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(first);
  const [e] = await history(page);
  expect(e).toMatchObject({
    gameId: 'chicago',
    winners: [first],
    scores: { [first]: 61, [second]: 0 }
  });

  // annuler le coup décisif retire la partie de l'historique
  await btn(page, '↩ Annuler le dernier coup').click();
  await expect(dialog).toBeHidden();
  expect(await history(page)).toEqual([]);
  await pocket(page, 8);
  expect((await history(page)).map((x) => x.scores[first])).toEqual([62]);
});

test('passer la main, annuler', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 9);
  await expect(ball(page, 9)).toBeDisabled();
  await btn(page, 'Suivant →').click();
  await pocket(page, 4);
  await expect(page.getByText(`${second} 4 / 61`)).toBeVisible();
  await undoBtn(page).click();
  await expect(page.getByText(`${second} 0 / 61`)).toBeVisible();
  await expect(ball(page, 4)).toBeEnabled();
  await undoBtn(page).click(); // annule le « Suivant »
  await undoBtn(page).click(); // annule la 9
  await expect(page.getByText(`${first} 0 / 61`)).toBeVisible();
  await expect(undoBtn(page)).toBeDisabled();
});

test('break en cours et meilleur break, jusque dans l’historique', async ({ page }) => {
  const [first, second] = await start(page);
  const now = page.getByText(/^Break en cours\s:/);
  await expect(now).toHaveText(/:\s0$/);
  await pocket(page, 3, 6);
  await expect(now).toHaveText(/:\s9$/);
  await btn(page, 'Suivant →').click();
  await expect(now).toHaveText(/:\s0$/);
  await pocket(page, 2);
  await btn(page, 'Suivant →').click();
  await pocket(page, 15, 14, 13, 10); // first : 9 + 52 = 61, break de 52
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/Meilleur break\s:\s52/);
  const [e] = await history(page);
  expect(e.extras).toEqual({ [first]: { breakMax: 52 }, [second]: { breakMax: 2 } });
});

test('toutes les billes sans 61 : égalité', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 15, 14, 13, 11, 7); // 60
  await btn(page, 'Suivant →').click();
  await pocket(page, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12); // 60
  await expect(page.getByRole('dialog')).toContainText('Égalité !');
  const [e] = await history(page);
  expect(e.winners.sort()).toEqual([first, second].sort());
  expect(e.scores).toEqual({ [first]: 60, [second]: 60 });
});

// Mode match : la casse de la partie suivante suit l'option « Ordre de casse ».
// Le premier joueur gagne la partie 1 : en alternance l'autre casse, sinon lui.
for (const [chip, sameStarter] of [
  ['🔄 Alternée', false],
  ['🏆 Vainqueur', true]
]) {
  test(`match, casse « ${chip} » : qui commence la partie 2`, async ({ page }) => {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await switchAfter(page, 'Mode match').click();
    await btn(page, chip).click();
    await btn(page, '🏆 Lancer le match !').click();
    const starts = page.getByText(/commence\s!/).last();
    await expect(starts).toBeVisible();
    const first = (await starts.innerText()).includes('Alice') ? 'Alice' : 'Bob';
    const second = first === 'Alice' ? 'Bob' : 'Alice';

    await pocket(page, 15, 14, 13, 12, 7);
    await btn(page, 'Partie suivante →').click();
    await expect(
      page.getByText(`${sameStarter ? first : second} commence\u202f!`).last()
    ).toBeVisible();
  });
}

// « Infos match » : le compteur de chaque joueur vise la majorité des manches.
for (const [bo, target] of [
  [3, 2],
  [5, 3],
  [7, 4]
]) {
  test(`infos match en BO${bo} : objectif ${target} victoires`, async ({ page }) => {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await switchAfter(page, 'Mode match').click();
    const plus = page.locator('.stepper-btn').last();
    for (let n = 3; n < bo; n += 2) await plus.click();
    await expect(page.getByText(`${bo} manches`)).toBeVisible();
    await btn(page, '🏆 Lancer le match !').click();
    await page.getByRole('button', { name: 'Infos match' }).click();
    await expect(page.getByText(`0 / ${target}`)).toHaveCount(2);
  });
}

test('faute : pas de bouton en « remise en jeu » (par défaut)', async ({ page }) => {
  await page.goto('chicago');
  await expect(btn(page, '🔁 Remise en jeu')).toHaveClass(/active/);
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(btn(page, 'Suivant →')).toBeVisible();
  await expect(btn(page, '⚠️ Faute')).toHaveCount(0);
});

test('faute en variante « perdue » : billes choisies barrées, sans points, annulable', async ({
  page
}) => {
  const [first, second] = await start(page, { lost: true });
  await pocket(page, 9);
  await btn(page, '⚠️ Faute').click();
  const d = page.getByRole('dialog');
  // seules les billes encore sur la table se sélectionnent
  await expect(d.getByRole('button', { name: 'Bille 9', exact: true })).toHaveCount(0);
  await expect(btn(page, 'Aucune bille tombée : passer la main')).toBeVisible();
  await d.getByRole('button', { name: 'Bille 4', exact: true }).click();
  await d.getByRole('button', { name: 'Bille 12', exact: true }).click();
  await d.getByRole('button', { name: 'Bille 12', exact: true }).click(); // désélectionne
  await d.getByRole('button', { name: 'Bille 15', exact: true }).click();
  await btn(page, 'Perdre 2 billes et passer la main').click();
  await expect(d).toBeHidden();

  // barrées, désactivées, sans points ; la main est passée
  await expect(btn(page, 'Bille 4 (perdue)')).toBeDisabled();
  await expect(btn(page, 'Bille 15 (perdue)')).toBeDisabled();
  await expect(ball(page, 12)).toBeEnabled();
  await expect(page.getByText(`${first} 9 / 61`)).toBeVisible();
  await pocket(page, 5);
  await expect(page.getByText(`${second} 5 / 61`)).toBeVisible();

  // annuler la bille 5, puis la faute : les billes reviennent
  await undoBtn(page).click();
  await undoBtn(page).click();
  await expect(ball(page, 4)).toBeEnabled();
  await expect(ball(page, 15)).toBeEnabled();
  await expect(page.locator('.chicago-ball.lost')).toHaveCount(0);
});
