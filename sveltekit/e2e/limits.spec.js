/**
 * Cas limites, dans chaque jeu : le nombre maximum de joueurs (15), avec des
 * noms qui piègent souvent le code (mots réservés de JavaScript, emoji,
 * écritures non latines, balises HTML, nom très long).
 *
 * On vérifie que la partie se lance, que chaque nom s'affiche tel quel, que
 * rien ne déborde en largeur, et que la partie se reprend après une fermeture
 * de l'appli avec les mêmes joueurs.
 */
import {
  test,
  expect,
  btn,
  switchAfter,
  setupMax,
  expectNoHorizontalOverflow,
  NAME_INPUT
} from './fixtures.js';
import { GAMES, PLAYER_LIMIT } from '../src/lib/games.js';

/** Nombre maximum de joueurs de chaque jeu : PLAYER_LIMIT, sauf ceux-ci. */
const MAX = { chicago: 4, rds: 1 };

for (const game of GAMES) {
  test(`${game.id} : nombre maximum de joueurs, noms piégés, reprise`, async ({ page }) => {
    const names = await setupMax(page, game.id);
    expect(names).toHaveLength(MAX[game.id] ?? PLAYER_LIMIT);
    await expect(page.locator('.game-layout')).toBeVisible();

    // chaque nom affiché tel quel (le HTML n'est jamais interprété)
    for (const name of names) await expect(page.getByText(name).first()).toBeAttached();
    expect(await page.locator('.game-layout b').count()).toBe(0);
    await expectNoHorizontalOverflow(page);

    // fermeture de l'appli puis reprise : mêmes joueurs
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('pool_party_saved_game')))
      .not.toBeNull();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('pool_party_saved_game'))
    );
    expect([...saved.players].sort()).toEqual([...names].sort());
    await page.reload();
    await expect(page.getByText('▶ Partie reprise')).toBeVisible();
    for (const name of names) await expect(page.getByText(name).first()).toBeAttached();
  });
}

test('profils aux noms piégés : partie, historique et statistiques', async ({ page }) => {
  const names = ['__proto__', 'constructor', 'toString', '<b>gras</b>'];
  await page.goto('players');
  for (const n of names) {
    await page.getByRole('textbox', { name: 'Nom du joueur' }).fill(n);
    await btn(page, 'Créer').click();
  }
  await expect(page.getByText(`Profils (${names.length})`)).toBeVisible();

  await page.goto('nineball');
  await expect(btn(page, '🎱 Lancer la partie !')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: '+', exact: true }).first().click();
  await page.getByRole('button', { name: '+', exact: true }).first().click();
  for (const n of names) {
    await page.getByPlaceholder(NAME_INPUT).first().click();
    await page.getByRole('button', { name: n, exact: false }).first().click();
  }
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await btn(page, '🏆 Le vainqueur est…').click();
  await page.getByRole('dialog').getByRole('button', { name: 'constructor' }).click();
  await expect(page.getByRole('dialog')).toContainText('constructor');
  const [entry] = await page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_history')));
  expect(entry.players.map((p) => p.name)).toEqual(names);
  expect(entry.players.every((p) => typeof p.profileId === 'string')).toBe(true);
  expect(entry.winners).toEqual(['constructor']);

  await page.goto('stats');
  await expect(btn(page, /constructor 1 victoire/)).toBeVisible();
  for (const n of ['__proto__', 'toString', '<b>gras</b>'])
    await expect(btn(page, new RegExp(`${n.replace(/[<>/]/g, '.')} 0 victoire`))).toBeVisible();
  await btn(page, /__proto__/).click();
  await expect(page.getByText('Parties', { exact: true }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
