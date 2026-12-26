/**
 * Socle commun des tests e2e.
 *
 * - Langue forcée en français (pas de sélecteur de langue au démarrage).
 * - Math.random remplacé par un générateur déterministe : les tirages au sort
 *   (ordre des joueurs, casse, jokers…) sont les mêmes à chaque exécution.
 * - Astuces de début de partie masquées (sauf si un test les réactive).
 * - Helpers pour lire ce que l'appli a enregistré dans localStorage.
 */
import { test as base, expect } from '@playwright/test';

/** Jeux qui ont des astuces au lancement. */
export const TIP_GAMES = [
  'fiveball',
  'casin',
  'snooker',
  'killer',
  'cutthroat',
  'straightpool',
  'carom',
  'chicago',
  'nineball',
  'tenball',
  'pool',
  'blackball'
];

export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('pageerror', (err) => {
      throw err;
    });
    await page.addInitScript((TIP_GAMES) => {
      localStorage.setItem('pool_party_lang', 'fr');
      // astuces « Bon à savoir » masquées : elles couvriraient chaque partie
      // (testées à part, voir tips.spec.js)
      if (localStorage.getItem('pool_party_tips_hidden') === null) {
        localStorage.setItem('pool_party_tips_hidden', JSON.stringify(TIP_GAMES));
      }
      // mulberry32, graine fixe
      let a = 0x9e3779b9;
      Math.random = () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }, TIP_GAMES);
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
