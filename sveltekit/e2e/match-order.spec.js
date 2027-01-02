// Match à 3 joueurs avec l'ordre aléatoire : avant chaque partie, la fenêtre
// « 🔀 Ordre de jeu » (garder l'ordre ou le retirer au sort). Le Chicago a
// ses propres tests ; ici le 14-1 (jeux à breaks) et le Killer.
import { test, expect, btn, switchAfter, addGuests, setNumber } from './fixtures.js';

/** Joueur dont c'est le tour : carte marquée (Killer) ou bandeau « Tour de … ». */
async function current(page) {
  const card = page.locator('[aria-current="true"]');
  const text = (await card.count())
    ? await card.first().innerText()
    : await page
        .getByText(/Tour de (Alice|Bob|Chloé)/)
        .first()
        .innerText();
  return text.match(/Alice|Bob|Chloé/)[0];
}

const GAMES = [
  {
    id: 'straightpool',
    async start(page) {
      await setNumber(page, 2, 3); // 3 joueurs
      await setNumber(page, 50, 10, 1, 10); // cible 10
      await btn(page, 'Suivant →').click();
      await addGuests(page, ['Alice', 'Bob', 'Chloé']);
      await btn(page, 'Suivant →').click();
    },
    // le joueur actif atteint la cible (10)
    async win(page) {
      for (let i = 0; i < 10; i++) await btn(page, '+').click();
    }
  },
  {
    id: 'killer',
    async start(page) {
      await setNumber(page, 4, 3); // 3 joueurs (4 par défaut)
      await btn(page, 'Suivant →').click();
      await addGuests(page, ['Alice', 'Bob', 'Chloé']);
      await btn(page, 'Suivant →').click();
    },
    // le joueur actif réussit, les deux autres ratent, jusqu'à ce qu'il reste seul
    async win(page) {
      const dialog = page.getByRole('dialog');
      for (let i = 0; i < 40 && !(await dialog.isVisible()); i++) {
        await btn(page, '✅ Tir réussi').click();
        for (let k = 0; k < 2 && !(await dialog.isVisible()); k++) {
          await btn(page, '❌ Tir raté').click();
        }
      }
    }
  }
];

for (const g of GAMES) {
  test(`${g.id} : match à 3, garder l’ordre puis ne plus demander`, async ({ page }) => {
    await page.goto(g.id);
    await g.start(page);
    await switchAfter(page, 'Mode match').click();
    await btn(page, '🏆 Lancer le match !').click();
    await expect(page.locator('.game-layout')).toBeVisible();
    const first = await current(page);
    await g.win(page);
    await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
    await btn(page, 'Partie suivante →').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('🔀 Ordre de jeu');
    // la casse tourne : ce n'est plus le premier joueur qui casse
    await expect(dialog).toContainText(/(Alice|Bob|Chloé) casse/);
    await expect(dialog).not.toContainText(`${first} casse`);
    await page.getByLabel('Ne plus demander pour ce match').check();
    await btn(page, /Garder l.ordre/).click();
    await expect(page.locator('.game-layout')).toBeVisible();
    expect(await current(page)).not.toBe(first);

    // choix retenu : la partie suivante démarre sans la question
    await g.win(page);
    const over = page.getByText(/remporte le match|Partie 2\/3 terminée/).first();
    await expect(over).toBeVisible();
    if (await page.getByText('Partie 2/3 terminée').isVisible()) {
      await btn(page, 'Partie suivante →').click();
      await expect(page.getByText('🔀 Ordre de jeu')).toHaveCount(0);
    }
  });
}
