// Appli installable et utilisable hors ligne : le service worker met toute
// l'appli en cache (pages, code, images, règles) au premier chargement.
// Servi comme sur GitHub Pages (e2e/ghpages-server.js), pas par vite preview.
import { test, expect } from './fixtures.js';

test.use({ serviceWorkers: 'allow', baseURL: 'http://localhost:4180/pool_party/' });

/** Attend que le service worker contrôle la page. */
async function waitForServiceWorker(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test('hors ligne : accueil, règles, un jeu et ses images', async ({ page, context }) => {
  await page.goto('');
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Jouer à Casin' })).toBeVisible();

  // Les règles (markdown) viennent aussi du cache.
  const card = page.getByRole('link', { name: 'Jouer à Chicago' }).locator('..');
  await card.getByRole('button', { name: 'Règles' }).click();
  await expect(page.getByText(/61/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Navigation vers un jeu, image du titre comprise.
  await page.getByRole('link', { name: 'Jouer à Chicago' }).click();
  await expect(page.getByRole('heading', { name: 'Chicago' })).toBeVisible();
  const icon = page.locator('img.icon-title').first();
  await expect.poll(() => icon.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  // Chargement direct d'une autre page, depuis le cache.
  await page.goto('stats');
  await expect(page.getByText('Statistiques').first()).toBeVisible();
});

test('fiche d’un joueur : rechargement et hors ligne (page non prérendue)', async ({
  page,
  context
}) => {
  await page.goto('players');
  await page.getByPlaceholder(/nom/i).fill('Alice');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByRole('button', { name: 'Alice' }).click();
  await expect(page).toHaveURL(/\/stats\/.+/);
  const url = page.url();

  // Le service worker est enregistré à la racine de l'appli, même depuis cette page.
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(new URL(scope).pathname).toBe('/pool_party/');

  await waitForServiceWorker(page);
  await expect(page.getByText('Aucune partie enregistrée')).toBeVisible();

  await context.setOffline(true);
  await page.goto(url);
  await expect(page.getByText('Aucune partie enregistrée')).toBeVisible();
});

test.describe('sans service worker (première visite)', () => {
  test.use({ serviceWorkers: 'block' });

  test('lien direct vers la fiche d’un joueur : l’appli démarre', async ({ page }) => {
    await page.goto('players');
    await page.getByPlaceholder(/nom/i).fill('Alice');
    await page.getByRole('button', { name: 'Créer' }).click();
    await page.getByRole('button', { name: 'Alice' }).click();
    await expect(page).toHaveURL(/\/stats\/.+/);

    // Rechargement direct : GitHub Pages répond par 404.html, qui est l'appli.
    const response = await page.reload();
    expect(response?.status()).toBe(404);
    await expect(page.getByText('Aucune partie enregistrée')).toBeVisible();
  });

  test('page inconnue : page d’erreur traduite', async ({ page }) => {
    await page.goto('nimporte-quoi');
    await expect(page.getByText("Cette page n'existe pas.")).toBeVisible();
    await page.addInitScript(() => localStorage.setItem('pool_party_lang', 'en'));
    await page.reload();
    await expect(page.getByText("This page doesn't exist.")).toBeVisible();
    await page.getByRole('link', { name: '← Back to home' }).click();
    await expect(page.getByRole('link', { name: /Chicago/ })).toBeVisible();
  });
});
