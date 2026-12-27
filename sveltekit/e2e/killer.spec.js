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

const turn = (page, name) => expect(page.getByText(new RegExp(`^Tour de ${name}`))).toBeVisible();

test('partie complète : vies, noire, jokers, tour forcé, victoire et annulation', async ({
  page
}) => {
  await page.goto('killer');
  await setNumber(page, 4, 3);
  // choix libre : le mode par défaut
  await expect(btn(page, '🃏 Choix libre')).toHaveClass(/active/);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Carl']);
  await btn(page, 'Suivant →').click();
  await btn(page, '1 vie').first().click(); // Alice : 1 vie
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await turn(page, 'Alice');

  await btn(page, '❌ Tir raté').click(); // Alice éliminée
  await turn(page, 'Bob');
  await btn(page, '✅ Tir réussi').click();
  await turn(page, 'Carl');
  await btn(page, 'Bille noire').click(); // Carl : 4 vies
  await turn(page, 'Bob');

  await btn(page, '🃏 Joker').click();
  await btn(page, /Passez votre tour/).click(); // Bob passe
  await turn(page, 'Carl');

  await btn(page, '🃏 Joker').click();
  await btn(page, /Choisir un joueur/).click();
  const targets = page.getByRole('dialog');
  await expect(targets.getByRole('button', { name: /Alice/ })).toHaveCount(0); // éliminée
  await targets.getByRole('button', { name: /Bob/ }).click();
  await expect(page.getByText('Tour de Bob Forcé')).toBeVisible(); // tour forcé de Bob
  await expect(btn(page, '🃏 Joker (bloqué)')).toBeDisabled();
  await btn(page, '❌ Tir raté').click(); // Bob : 2 vies
  await turn(page, 'Carl'); // retour à Carl

  await btn(page, '❌ Tir raté').click(); // Carl 3
  await btn(page, '❌ Tir raté').click(); // Bob 1
  await btn(page, '❌ Tir raté').click(); // Carl 2
  await btn(page, '❌ Tir raté').click(); // Bob 0 → Carl gagne

  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Carl');
  await expect(dialog).toContainText('Dernier survivant');
  const [e] = await history(page);
  expect(e).toMatchObject({
    gameId: 'killer',
    winners: ['Carl'],
    scores: { Alice: 0, Bob: 0, Carl: 2 }
  });

  await btn(page, '↩ Annuler le dernier coup').click();
  await expect(dialog).toBeHidden();
  await turn(page, 'Bob');
  await undoBtn(page).click();
  await turn(page, 'Carl');
});

test('mode aléatoire : le joker tiré est annoncé et consommé', async ({ page }) => {
  await page.goto('killer');
  await setNumber(page, 4, 2);
  await btn(page, '🎲 Aléatoire').click();
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText('🃏 Jokers : 0/3')).toHaveCount(2);
  await btn(page, '🃏 Joker').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Tirer un joker aléatoire/ })
    .click();
  // le tirage dépend de l'aléa : on vérifie seulement qu'un joker a été consommé
  await expect(page.getByText('🃏 Jokers : 1/3')).toBeVisible();
  await expect(undoBtn(page)).toBeEnabled();
});
