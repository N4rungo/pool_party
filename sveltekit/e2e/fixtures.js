/**
 * Socle commun des tests e2e.
 *
 * - Langue forcée en français (pas de sélecteur de langue au démarrage).
 * - Math.random remplacé par un générateur déterministe : les tirages au sort
 *   (ordre des joueurs, casse, jokers…) sont les mêmes à chaque exécution.
 * - Helpers pour lire ce que l'appli a enregistré dans localStorage.
 */
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('pageerror', (err) => {
      throw err;
    });
    await page.addInitScript(() => {
      localStorage.setItem('pool_party_lang', 'fr');
      // mulberry32, graine fixe
      let a = 0x9e3779b9;
      Math.random = () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
    await use(page);
  }
});

export { expect };

/** Historique des parties enregistré par l'appli. */
export async function history(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_history') ?? '[]'));
}

/** État du match en cours. */
export async function matchState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_match') ?? 'null'));
}

/** Clique un bouton par son nom accessible (texte, alt d'image…). */
export function btn(page, name) {
  return page.getByRole('button', { name, exact: typeof name === 'string' });
}

/** Active / désactive un interrupteur de réglage par son libellé. */
export async function toggle(page, label) {
  await page.locator('label', { hasText: label }).getByRole('switch').click();
}

/** Bouton « annuler » de l'en-tête de jeu. */
export function undoBtn(page) {
  return page.locator('.btn-undo');
}

/** Interrupteur qui suit un libellé (« 🔀 Ordre aléatoire », « 👥 Mode équipe »…). */
export function switchAfter(page, label) {
  return page.getByText(label).first().locator('xpath=following::*[@role="switch"][1]');
}

/** Saisit les joueurs comme invités, dans l'ordre des emplacements libres. */
export async function addGuests(page, names) {
  for (const name of names) {
    const input = page.getByPlaceholder('Rechercher ou saisir un nom…').first();
    await input.fill(name);
    await input.press('Enter');
  }
}

/**
 * Règle un sélecteur numérique (le n-ième « − / + » de l'écran) de `from`
 * à `to`, par pas de `step`.
 */
export async function setNumber(page, from, to, nth = 0, step = 1) {
  const b = page.getByRole('button', { name: to > from ? '+' : '−', exact: true }).nth(nth);
  for (let i = 0; i < Math.abs(to - from) / step; i++) await b.click();
}
