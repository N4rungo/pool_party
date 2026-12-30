/**
 * Réglages « Écran toujours allumé » et « Vibration » : on espionne les API
 * du navigateur (Screen Wake Lock, Vibration) pour vérifier qu'elles sont
 * appelées pendant une partie, et plus du tout une fois le réglage coupé.
 */
import { test, expect, btn, addGuests } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__device = { vibrations: [], locks: 0, released: 0 };
    navigator.vibrate = (pattern) => {
      window.__device.vibrations.push(pattern);
      return true;
    };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          window.__device.locks++;
          const listeners = [];
          return {
            release: async () => {
              window.__device.released++;
              listeners.forEach((l) => l());
            },
            addEventListener: (_t, l) => listeners.push(l)
          };
        }
      }
    });
  });
});

const device = (page) => page.evaluate(() => window.__device);

async function startChicago(page) {
  await page.goto('chicago');
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText(/commence\s!/)).toBeVisible();
}

test('par défaut : écran gardé allumé et vibration en jeu, pas avant', async ({ page }) => {
  await page.goto('chicago');
  await addGuests(page, ['Alice', 'Bob']);
  expect(await device(page)).toEqual({ vibrations: [], locks: 0, released: 0 });

  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.getByText(/commence\s!/)).toBeVisible();
  await expect.poll(async () => (await device(page)).locks).toBe(1);

  await btn(page, 'Bille 15').click();
  await expect.poll(async () => (await device(page)).vibrations).toEqual([12]);
});

test('réglages coupés : ni verrou ni vibration, et ça persiste', async ({ page }) => {
  await page.goto('settings');
  const awake = page.getByRole('switch', { name: 'Écran toujours allumé' });
  const vib = page.getByRole('switch', { name: 'Vibration' });
  await expect(awake).toHaveAttribute('aria-checked', 'true');
  await expect(vib).toHaveAttribute('aria-checked', 'true');
  await awake.click();
  await page.getByText('Vibration', { exact: true }).click(); // le libellé marche aussi
  await expect(awake).toHaveAttribute('aria-checked', 'false');
  await expect(vib).toHaveAttribute('aria-checked', 'false');

  await page.reload();
  await expect(page.getByRole('switch', { name: 'Vibration' })).toHaveAttribute(
    'aria-checked',
    'false'
  );

  await startChicago(page);
  await btn(page, 'Bille 15').click();
  await expect(btn(page, 'Bille 15')).toBeDisabled();
  const d = await device(page);
  expect(d.locks).toBe(0);
  expect(d.vibrations).toEqual([]);
});

test("réactiver l'écran allumé depuis les réglages reprend effet en partie", async ({ page }) => {
  await page.goto('settings');
  await page.getByRole('switch', { name: 'Écran toujours allumé' }).click();
  await startChicago(page);
  await btn(page, 'Bille 15').click();
  expect((await device(page)).locks).toBe(0);
  // les réglages sont relus à chaque partie
  await page.goto('settings');
  await page.getByRole('switch', { name: 'Écran toujours allumé' }).click();
  await page.goto('.');
  await page.getByText('Reprendre ▶').click();
  await expect.poll(async () => (await device(page)).locks).toBe(1);
});
