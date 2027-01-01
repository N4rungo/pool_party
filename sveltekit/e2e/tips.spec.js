// Astuces « Bon à savoir » : ouvertes au premier lancement d'un jeu, « Ne
// plus afficher », et toujours accessibles depuis le haut des règles.
import { test, expect, btn, addGuests, setNumber, switchAfter, TIP_GAMES } from './fixtures.js';
import fr from '../src/lib/i18n/fr.json' with { type: 'json' };
import en from '../src/lib/i18n/en.json' with { type: 'json' };

/** Astuces réactivées, une seule fois (les rechargements gardent le choix). */
async function showTips(page) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('tips-reset')) {
      sessionStorage.setItem('tips-reset', '1');
      localStorage.setItem('pool_party_tips_hidden', '[]');
    }
  });
}

async function startChicago(page) {
  await page.goto('chicago');
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
}

test('chaque jeu à astuces a ses textes, en français et en anglais', () => {
  for (const id of TIP_GAMES) {
    expect(fr.tips[id]?.length, id).toBeGreaterThanOrEqual(3);
    expect(en.tips[id]?.length, id).toBe(fr.tips[id].length);
  }
});

test('premier lancement : astuces, puis plus rien une fois « Ne plus afficher » coché', async ({
  page
}) => {
  await showTips(page);
  await startChicago(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('💡 Bon à savoir');
  await expect(dialog).toContainText('Visez toujours la bille la plus basse');
  await page.getByLabel('Ne plus afficher au lancement').check();
  await btn(page, 'Compris').click();
  await expect(dialog).toBeHidden();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_tips_hidden')))
  ).toEqual(['chicago']);

  // nouvelle visite (la partie reprend) : pas d'astuces au lancement
  await page.reload();
  await expect(page.locator('.game-layout')).toBeVisible();
  await expect(page.getByText('💡 Bon à savoir')).toBeHidden();

  // toujours accessibles depuis les règles, la case reste cochée
  await btn(page, 'Règles').click();
  await btn(page, '💡 Astuces').click();
  await expect(page.getByText('💡 Bon à savoir')).toBeVisible();
  await expect(page.getByLabel('Ne plus afficher au lancement')).toBeChecked();
  // décocher : elles reviendront au prochain lancement
  await page.getByLabel('Ne plus afficher au lancement').uncheck();
  await btn(page, 'Compris').click();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_tips_hidden')))
  ).toEqual([]);
});

test('sans « Ne plus afficher » : à chaque lancement, pas après « Annuler » ni « Rejouer »', async ({
  page
}) => {
  await showTips(page);
  await page.goto('nineball');
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText('💡 Bon à savoir')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('La 9 gagne, même sur la casse');
  await btn(page, 'Compris').click();
  await btn(page, '🏆 Bob').click();
  // annuler la victoire : retour au plateau, pas d'astuces
  await btn(page, '↩ Annuler le dernier coup').click();
  await expect(page.locator('.game-layout')).toBeVisible();
  await expect(page.getByText('💡 Bon à savoir')).toBeHidden();
  await btn(page, '🏆 Bob').click();
  await btn(page, '🔄 Rejouer').click();
  await expect(page.locator('.game-layout')).toBeVisible();
  await expect(page.getByText('💡 Bon à savoir')).toBeHidden();
  // retour à l'accueil puis nouveau lancement : elles reviennent
  await btn(page, '🏆 Alice').click();
  await btn(page, '🏠 Accueil').click();
  await page.getByRole('link', { name: 'Jouer à 9-Ball' }).click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText('💡 Bon à savoir')).toBeVisible();
});

test('pas d’astuces en revenant au plateau : continuer pour la 2e place, annuler une arrivée', async ({
  page
}) => {
  await showTips(page);
  await page.goto('carom');
  await setNumber(page, 2, 3);
  await setNumber(page, 20, 5, 1, 5);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Chloé']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const tips = page.getByText('💡 Bon à savoir');
  await expect(tips).toBeVisible();
  await btn(page, 'Compris').click();
  const plus = page.locator('.game-layout-footer').getByRole('button', { name: '+' });
  for (let i = 0; i < 5; i++) await plus.click(); // Alice gagne
  await btn(page, '▶ Continuer pour la 2e place').click();
  await expect(page.locator('.game-layout')).toBeVisible();
  await expect(tips).toBeHidden();
  for (let i = 0; i < 5; i++) await plus.click(); // Bob 2e
  await btn(page, '↩ Annuler le dernier coup').click();
  await expect(page.locator('.game-layout')).toBeVisible();
  await expect(tips).toBeHidden();
});

test('les règles depuis l’accueil ont aussi le lien, sauf le RDS', async ({ page }) => {
  await page.goto('');
  const card = (name) => page.getByRole('link', { name: `Jouer à ${name}` }).locator('..');
  await card('5-Ball').getByRole('button', { name: 'Règles' }).click();
  await btn(page, '💡 Astuces').click();
  await expect(page.getByText('Votre bille (celle que vous frappez) est grisée')).toBeVisible();
  await btn(page, 'Compris').click();
  await page.keyboard.press('Escape');
  await page.goto('');
  await card('RDS').getByRole('button', { name: 'Règles' }).click();
  await expect(page.locator('.rules-content')).toBeVisible();
  await expect(btn(page, '💡 Astuces')).toHaveCount(0);
});
