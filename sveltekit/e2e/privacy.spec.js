// Politique de confidentialité : son adresse est déclarée sur la fiche du
// Play Store (https://n4rungo.github.io/pool_party/privacy).
import { test as base } from '@playwright/test';
import { test, expect, btn } from './fixtures.js';

test('depuis les Réglages, onglet Réglages actif, retour', async ({ page }) => {
  await page.goto('settings');
  await page.getByRole('link', { name: 'Politique de confidentialité' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Politique de confidentialité');
  await expect(page.getByText('vos données restent sur votre appareil')).toBeVisible();
  await expect(page.getByText('Dernière mise à jour : 19 décembre 2026')).toBeVisible();
  await expect(btn(page, 'Réglages')).toHaveClass(/active/);

  await page.getByRole('link', { name: '← Réglages' }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

// Visiteur venu du Play Store : aucune langue encore choisie.
base('lien direct : pas de choix de langue imposé, sélecteur FR / EN', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Choisissez votre langue')).toHaveCount(0);

  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  await expect(page.getByText('Last updated: December 19, 2026')).toBeVisible();
  await page.getByRole('button', { name: 'FR', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Politique de confidentialité');
});
