import { test, expect, btn, undoBtn } from './fixtures.js';

const progress = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_rds_progress') ?? '{}'));
const level = (page, n) => expect(page.getByText(`Niveau ${n}`, { exact: true })).toBeVisible();

async function launchWithProfile(page, name, { create = false } = {}) {
  await page.goto('rds');
  const input = page.getByPlaceholder('Rechercher ou saisir un nom…');
  if (create) {
    await input.fill(name);
    await btn(page, '+ Créer le profil').click();
  } else {
    await input.click();
    await page
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
  }
}

test('profil : progression sauvegardée, intro masquable, montée et descente de niveau', async ({
  page
}) => {
  await launchWithProfile(page, 'Alice', { create: true });
  await btn(page, '+').click(); // départ niveau 2
  await btn(page, '🎱 Lancer la partie !').click();

  const intro = page.getByRole('dialog');
  await expect(intro).toContainText('Bon à savoir');
  await intro.getByLabel('Ne plus afficher au lancement').check();
  await intro.getByRole('button', { name: 'Compris' }).click();
  await level(page, 2);

  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await expect(page.getByRole('dialog')).toContainText('2 racks sur 3');
  await btn(page, '⬆️ Niveau suivant').click();
  await level(page, 3);
  let [prog] = Object.values(await progress(page));
  expect(prog).toEqual({ hideIntro: true, lastLevel: 3, maxLevel: 3 });

  // 1 rack sur 3 : on reste
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '❌ Rack raté').click();
  await btn(page, '❌ Rack raté').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button').first().click();
  await level(page, 3);

  // 0 rack : on descend
  for (let i = 0; i < 3; i++) await btn(page, '❌ Rack raté').click();
  await expect(page.getByRole('dialog')).toContainText('0 rack sur 3');
  await btn(page, "OK, je descends d'un niveau").click();
  await level(page, 2);
  [prog] = Object.values(await progress(page));
  expect(prog).toMatchObject({ lastLevel: 2, maxLevel: 3 });

  // annuler la descente
  await undoBtn(page).click();
  await expect(page.getByRole('dialog')).toContainText('0 rack sur 3');
  await btn(page, 'Rester à ce niveau').click();
  await level(page, 3);

  // quitter, puis relancer avec le même profil : on reprend au dernier niveau, sans l'intro
  await page.locator('.btn-home').click();
  await btn(page, 'Abandonner').click();
  await launchWithProfile(page, 'Alice');
  await btn(page, '🎱 Lancer la partie !').click();
  await level(page, 3);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Meilleur: 3')).toBeVisible();
});

test('invité : rien n’est sauvegardé', async ({ page }) => {
  await page.goto('rds');
  await btn(page, '🎱 Lancer la partie !').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Compris' }).click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '⬆️ Niveau suivant').click();
  await level(page, 2);
  expect(await progress(page)).toEqual({});
});

async function launchGuestAt(page, n) {
  await page.goto('rds');
  const input = page.getByPlaceholder('Rechercher ou saisir un nom…');
  await input.fill('Invité');
  await input.press('Enter');
  for (let i = 1; i < n; i++) await btn(page, '+').last().click();
  await btn(page, '🎱 Lancer la partie !').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Compris' }).click();
  await level(page, n);
}

test('racks du 8-ball : composition rappelée sous le rack', async ({ page }) => {
  await launchGuestAt(page, 6);
  await expect(page.getByText('3 pleines', { exact: true })).toBeVisible();
  await expect(page.getByText('3 rayées', { exact: true })).toBeVisible();
  await expect(page.getByText('Placement libre, sauf les billes en couleur')).toBeVisible();
  // niveau sans composition imposée : pas de légende
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '⬆️ Niveau suivant').click();
  await level(page, 7);
  await expect(page.getByText(/pleines$/)).toHaveCount(0);
});

test('3 racks sur 3, et message spécial au dernier niveau', async ({ page }) => {
  await launchGuestAt(page, 15);
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await expect(page.getByRole('dialog')).toContainText('2 racks sur 3 !');
  await btn(page, '▶️ Continuer').click();
  await btn(page, '✅ Rack réussi').click();
  await expect(page.getByRole('dialog')).toContainText('3 racks sur 3 !');
  await btn(page, '⬆️ Niveau suivant').click();
  await level(page, 16);
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  const top = page.getByRole('dialog');
  await expect(top).toContainText('Incroyable !');
  await expect(top).toContainText('le niveau le plus difficile du RDS');
  await expect(top).not.toContainText('racks sur 3');
});
