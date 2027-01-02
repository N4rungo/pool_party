// Jeux où l'appli ne compte pas les points : on déclare juste le vainqueur
// de chaque partie (9-Ball, 10-Ball, Pool, Blackball).
import {
  test,
  expect,
  history,
  matchState,
  btn,
  switchAfter,
  addGuests,
  setNumber,
  undoBtn,
  re,
  TEAM_A
} from './fixtures.js';

const GAMES = [
  { id: 'nineball', title: '9-Ball', teamToggle: true },
  { id: 'tenball', title: '10-Ball', teamToggle: true },
  { id: 'pool', title: 'POOL', teamToggle: false },
  { id: 'blackball', title: 'Blackball', teamToggle: false }
];

for (const g of GAMES) {
  test.describe(g.id, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(g.id);
    });

    test('2 joueurs : victoire, historique, annulation et rejouer', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await btn(page, '🎱 Lancer la partie !').click();

      await expect(page.getByRole('heading', { name: new RegExp(g.title, 'i') })).toBeVisible();
      await expect(undoBtn(page)).toBeDisabled();
      await btn(page, '🏆 Bob').click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Bob');
      let h = await history(page);
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({
        gameId: g.id,
        winners: ['Bob'],
        players: [
          { name: 'Alice', profileId: null },
          { name: 'Bob', profileId: null }
        ]
      });

      // Annuler la victoire : retour en jeu, et la partie est retirée de l'historique
      await btn(page, '↩ Annuler le dernier coup').click();
      await expect(dialog).toBeHidden();
      expect(await history(page)).toEqual([]);
      await btn(page, '🏆 Alice').click();
      h = await history(page);
      expect(h.map((e) => e.winners[0])).toEqual(['Alice']);

      // Rejouer : nouvelle partie avec les mêmes joueurs
      await btn(page, '🔄 Rejouer').click();
      await expect(dialog).toBeHidden();
      await expect(btn(page, '🏆 Alice')).toBeVisible();
      await expect(btn(page, '🏆 Bob')).toBeVisible();
    });

    test('noms laissés vides : « Joueur N »', async ({ page }) => {
      await btn(page, '🎱 Lancer la partie !').click();
      await expect(btn(page, '🏆 Joueur 1')).toBeVisible();
      await expect(btn(page, '🏆 Joueur 2')).toBeVisible();
    });

    test('3 joueurs en équipes : victoire d’équipe', async ({ page }) => {
      await setNumber(page, 2, 3);
      await addGuests(page, ['Alice', 'Bob', 'Carl']);
      if (g.teamToggle) await switchAfter(page, 'Mode équipe').click();
      await btn(page, '🎱 Lancer la partie !').click();

      // Répartition par défaut : J1 et J3 en équipe A, J2 en B (seul → son nom)
      await btn(page, re('^🏆 ', TEAM_A, '$')).click();
      await expect(page.getByRole('dialog')).toContainText('Alice & Carl');
      const [e] = await history(page);
      expect(e.gameId).toBe(g.id);
      expect(e.winners).toEqual(expect.arrayContaining(['Alice', 'Carl']));
      expect(e.winners).not.toContain('Bob');
    });

    test('mode match en 3 manches : récap, victoire au match', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Lancer le match !').click();

      // victoire annulée depuis le récap : match et historique reviennent en arrière
      await btn(page, '🏆 Bob').click();
      await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
      await btn(page, '↩ Annuler le dernier coup').click();
      expect((await matchState(page)).matchScores).toEqual({ Alice: 0, Bob: 0 });
      expect(await history(page)).toEqual([]);

      await btn(page, '🏆 Alice').click();
      await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
      expect((await matchState(page)).matchScores).toEqual({ Alice: 1, Bob: 0 });
      await btn(page, 'Partie suivante →').click();

      await btn(page, '🏆 Alice').click();
      await expect(page.getByText('Partie 2/3 terminée')).toBeVisible();
      expect((await matchState(page)).matchScores).toEqual({ Alice: 2, Bob: 0 });
      expect(await history(page)).toHaveLength(2);
    });
  });
}
