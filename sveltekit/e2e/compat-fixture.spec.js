/**
 * Génère les données de référence des tests de compatibilité
 * (src/lib/stores/compat/*.json) : on joue de vraies parties, puis on relève
 * tout ce que l'appli a écrit dans localStorage.
 *
 * Ne tourne pas avec les autres tests. À relancer, sur la version publiée,
 * seulement quand le format des données change (voir compat/README.md) :
 *   COMPAT_FIXTURE=1.6.22 npx playwright test compat-fixture
 */
import { writeFileSync } from 'node:fs';
import { test, expect, btn, addGuests, setNumber, switchAfter } from './fixtures.js';

const VERSION = process.env.COMPAT_FIXTURE;
test.skip(!VERSION, 'génération des données de compatibilité (COMPAT_FIXTURE=<version>)');

const footer = (page) => page.locator('.game-layout-footer');
const plus = async (page, n) => {
  for (let i = 0; i < n; i++) await footer(page).getByRole('button', { name: '+' }).click();
};

async function pickProfile(page, name) {
  await page.getByPlaceholder('Rechercher ou saisir un nom…').first().click();
  await page
    .getByRole('button', { name: new RegExp(name) })
    .first()
    .click();
}

test('données enregistrées par une utilisation normale', async ({ page }) => {
  test.setTimeout(120_000);

  // Profils
  await page.goto('players');
  for (const n of ['Alice', 'Bob']) {
    await page.getByRole('textbox', { name: 'Nom du joueur' }).fill(n);
    await btn(page, 'Créer').click();
  }

  // RDS : progression d'Alice
  await page.goto('rds');
  await pickProfile(page, 'Alice');
  await btn(page, '🎱 Lancer la partie !').click();
  const intro = page.getByRole('dialog');
  await intro.getByLabel('Ne plus afficher ce message').check();
  await intro.getByRole('button', { name: 'Compris' }).click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '⬆️ Niveau suivant').click();

  // Carambole à 3, continuée pour la 2e place : scores, extras, places
  await page.goto('carom');
  await setNumber(page, 2, 3);
  await setNumber(page, 20, 5, 1, 5);
  await btn(page, 'Suivant →').click();
  await pickProfile(page, 'Alice');
  await pickProfile(page, 'Bob');
  await addGuests(page, ['Chloé']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await plus(page, 5); // Alice gagne
  await btn(page, '▶ Continuer pour la 2e place').click();
  await plus(page, 2);
  await footer(page).getByRole('button', { name: 'Suivant →' }).click();
  await plus(page, 5); // Chloé 2e
  await expect(page.getByRole('dialog')).toContainText('termine 2e');
  await btn(page, '🏠 Accueil').click();

  // 14-1 en match : partie 1 finie (breaks), partie 2 en cours (sauvegarde)
  await page.goto('straightpool');
  await setNumber(page, 50, 10, 1, 10);
  await btn(page, 'Suivant →').click();
  await pickProfile(page, 'Alice');
  await pickProfile(page, 'Bob');
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await switchAfter(page, 'Mode match').click();
  await btn(page, '🏆 Lancer le match !').click();
  for (let i = 0; i < 3; i++) await btn(page, '+').click();
  await btn(page, 'Suivant →').click();
  for (let i = 0; i < 10; i++) await btn(page, '+').click(); // Bob gagne la partie 1
  await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
  await btn(page, /Partie suivante/).click();
  for (let i = 0; i < 4; i++) await btn(page, '+').click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('pool_party_saved_game')))
    .not.toBeNull();

  // Réglages (la partie de 14-1 reste sauvegardée)
  await page.goto('');
  await page
    .getByRole('link', { name: 'Jouer à Snooker' })
    .locator('..')
    .getByRole('button', { name: 'Ajouter aux favoris' })
    .click();
  await page.goto('settings');
  await btn(page, 'Changer de thème').click();
  await page.getByRole('button', { name: /Bleu/ }).first().click();
  await page.getByRole('switch', { name: 'Vibration' }).click();

  const data = await page.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage)
        .filter((k) => k.startsWith('pool_party_'))
        .sort()
        .map((k) => [k, localStorage.getItem(k)])
    )
  );
  writeFileSync(
    new URL(`../src/lib/stores/compat/v${VERSION}.json`, import.meta.url),
    JSON.stringify(data, null, 2) + '\n'
  );
});
