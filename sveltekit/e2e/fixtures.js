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
import { PLAYER_LIMIT } from '../src/lib/games.js';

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

// ── Cas limites (limits.spec.js, viewports.spec.js) ─────────────────────────

/**
 * Noms qui piègent souvent le code : mots réservés de JavaScript, emoji,
 * écritures non latines, balise HTML, nom de 16 caractères (le maximum).
 */
export const TRICKY_NAMES = [
  '__proto__',
  'constructor',
  'toString',
  'hasOwnProperty',
  'valueOf',
  'Émilie 🎱',
  'Marie-Antoinette', // 16 caractères : le maximum à la saisie
  '李小龙',
  "O'Brien",
  '<b>gras</b>',
  'A',
  '12',
  'Zoé',
  'ÆØÅ',
  'Ñandú'
];

/** Pas de défilement horizontal : rien ne dépasse de l'écran. */
export async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow, 'contenu plus large que l’écran').toBeLessThanOrEqual(0);
}

export const NAME_INPUT = 'Rechercher ou saisir un nom…';
const LAUNCH = /Lancer la partie|Lancer le match/;

/**
 * Réglages : nombre de joueurs au maximum, saisie des noms, puis écrans
 * suivants jusqu'au lancement.
 * @returns {Promise<string[]>} les noms saisis
 */
export async function setupMax(page, gameId) {
  await page.goto(gameId);
  // page prête (count() n'attend pas) : le bouton de bas d'écran est là
  await expect(page.getByRole('button', { name: /Suivant|Lancer/ }).first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  const names = [];
  for (let screen = 0; screen < 5; screen++) {
    // le premier sélecteur numérique de l'écran de départ : le nombre de joueurs
    if (screen === 0) {
      const plus = page.getByRole('button', { name: '+', exact: true }).first();
      if (await plus.count()) {
        for (let i = 0; i < PLAYER_LIMIT && (await plus.isEnabled()); i++) await plus.click();
      }
    }
    for (let i = 0; i < PLAYER_LIMIT; i++) {
      const input = page.getByPlaceholder(NAME_INPUT).first();
      if (!(await input.count()) || names.length === TRICKY_NAMES.length) break;
      const name = TRICKY_NAMES[names.length];
      await input.fill(name);
      await input.press('Enter');
      names.push(name);
    }
    const random = page.getByText('Ordre aléatoire');
    if (await random.count()) {
      const sw = switchAfter(page, 'Ordre aléatoire');
      if ((await sw.getAttribute('aria-checked')) === 'true') await sw.click();
    }
    const launch = page.getByRole('button', { name: LAUNCH });
    if (await launch.count()) {
      await launch.click();
      // plus de joueurs que conseillé : on confirme
      const confirm = page.getByRole('dialog').getByRole('button', { name: /Lancer|Continuer/ });
      if (await confirm.count()) await confirm.first().click();
      return names;
    }
    await btn(page, 'Suivant →').click();
    await expect(page.getByRole('button', { name: /Suivant|Lancer/ }).first()).toBeVisible();
  }
  throw new Error(`${gameId} : bouton de lancement introuvable`);
}

// ── Noms d'équipe (duo de pierres précieuses tiré au sort) ──────────────────
/** Nom de l'équipe A (pierre bleue), en expression régulière. */
export const TEAM_A = '(?:Saphir|Lapis|Turquoise|Azurite|Iolite|Tanzanite)';
/** Nom de l'équipe B (pierre rouge). */
export const TEAM_B = '(?:Rubis|Grenat|Corail|Cornaline|Spinelle|Jaspe)';
/** Expression régulière construite à partir de morceaux (TEAM_A, TEAM_B, texte). */
export const re = (...parts) => new RegExp(parts.join(''));
