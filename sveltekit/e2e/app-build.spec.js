/**
 * Version Android : le build de l'appli (build-app/, `npm run build:app`) est
 * servi à la racine, sans service worker, comme dans Capacitor. Les autres
 * tests vérifient la version web : ici, on s'assure que l'appli embarquée
 * trouve bien tous ses fichiers (pages, images, règles des jeux).
 */
import { test, expect, btn } from './fixtures.js';
import { GAMES } from '../src/lib/games.js';
import fr from '../src/lib/i18n/fr.json' with { type: 'json' };
import { APP_PORT } from '../playwright.config.js';

test.use({ baseURL: `http://localhost:${APP_PORT}/` });

/** Relève les fichiers introuvables et les erreurs de la page. */
function watchErrors(page) {
  const errors = [];
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => {
    // préchargement interrompu par le changement de page : pas une erreur
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`échec ${r.url()}`);
  });
  return errors;
}

/** Toutes les images de la page sont chargées. */
async function expectImagesLoaded(page) {
  const broken = await page.evaluate(async () => {
    const imgs = [...document.images];
    await Promise.all(imgs.map((i) => (i.complete ? null : i.decode().catch(() => null))));
    return imgs.filter((i) => !i.naturalWidth).map((i) => i.src);
  });
  expect(broken).toEqual([]);
}

test('accueil, pages et images, sans service worker', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('');
  await expect(page.getByRole('link', { name: 'Jouer à Snooker' })).toBeVisible();
  await expectImagesLoaded(page);
  for (const path of ['players', 'stats', 'settings', 'privacy']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expectImagesLoaded(page);
  }
  const workers = await page.evaluate(async () =>
    navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0
  );
  expect(workers).toBe(0);
  expect(errors).toEqual([]);
});

for (const game of GAMES) {
  test(`${game.id} : écran du jeu et règles`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('');
    const card = page.getByRole('link', { name: `Jouer à ${fr.games.names[game.id]}` });
    await card.locator('..').getByRole('button', { name: 'Règles' }).click();
    const rules = page.getByRole('dialog');
    await expect(rules.locator('h1, h2, h3').first()).toBeVisible();
    await expect(rules.locator('.rules-error')).toHaveCount(0);
    await expectImagesLoaded(page);
    await rules.getByRole('button', { name: 'Fermer' }).click();

    await card.click();
    await expect(page.getByRole('button', { name: /Suivant|Lancer/ }).first()).toBeVisible();
    await expectImagesLoaded(page);
    expect(errors).toEqual([]);
  });
}

test('page ouverte directement (relance de l’appli sur un écran)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('stats');
  await expect(btn(page, /Classement|Joueurs/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
