// Squelette commun d'une partie (jeux « on déclare le vainqueur ») : ordre de jeu,
// choix du vainqueur à 3+,
// ordre de casse, retour à l'accueil, fin et abandon de match.
// Écrit avant la refonte du contrôleur de partie, pour la protéger.
import {
  test,
  expect,
  history,
  matchState,
  btn,
  switchAfter,
  addGuests,
  setNumber
} from './fixtures.js';

// Bouton du récap final qui ramène à l'accueil.
const MATCH_HOME = '🏠 Accueil';

// rotation : jeux avec un mode « chacun pour soi » à 3+ joueurs (9-Ball, 10-Ball)
const GAMES = [
  { id: 'nineball', title: '9-Ball', rules: '9-Ball', rotation: true, reminder: 'La 9 gagne' },
  {
    id: 'tenball',
    title: '10-Ball',
    rules: '10-Ball',
    rotation: true,
    reminder: 'La 10 gagne',
    call: 'Annonce obligatoire'
  },
  { id: 'pool', title: 'POOL', rules: 'Billard américain' },
  { id: 'blackball', title: 'Blackball', rules: 'Billard anglais' }
];

/** Noms affichés dans la liste « ordre de jeu », dans l'ordre. */
const playOrder = (page) => page.locator('.order-name').allInnerTexts();

for (const g of GAMES) {
  test.describe(`${g.id} — session`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(g.id);
    });

    test('3 joueurs chacun pour soi : ordre de jeu, « Qui a gagné ? », casse alternée', async ({
      page
    }) => {
      test.skip(!g.rotation, 'pas de mode individuel à 3+');
      await setNumber(page, 2, 3);
      await addGuests(page, ['Alice', 'Bob', 'Carl']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await btn(page, '🎱 Lancer la partie !').click();

      await expect(page.getByRole('heading', { name: new RegExp(g.title, 'i') })).toBeVisible();
      await expect(page.getByText(g.reminder)).toBeVisible();
      if (g.call) await expect(page.getByText(g.call)).toBeVisible();

      // Le casseur est en tête de liste, puis l'ordre continue en boucle
      const order = await playOrder(page);
      expect([...order].sort()).toEqual(['Alice', 'Bob', 'Carl']);
      const names = ['Alice', 'Bob', 'Carl'];
      const first = names.indexOf(order[0]);
      expect(order).toEqual([0, 1, 2].map((k) => names[(first + k) % 3]));
      await expect(page.locator('.order-row.is-breaker .order-name')).toHaveText(order[0]);

      await btn(page, '🏆 Le vainqueur est…').click();
      const pick = page.getByRole('dialog');
      await expect(pick).toContainText('Qui a gagné ?');
      await pick.getByRole('button', { name: /Bob/ }).click();

      const win = page.getByRole('dialog');
      await expect(win).toContainText('Bob');
      const [e] = await history(page);
      expect(e).toMatchObject({ gameId: g.id, winners: ['Bob'] });
      // L'historique garde l'ordre de saisie, pas l'ordre de casse
      expect(e.players.map((p) => p.name)).toEqual(['Alice', 'Bob', 'Carl']);

      // Rejouer : la casse passe au joueur suivant
      await btn(page, '🔄 Rejouer').click();
      expect((await playOrder(page))[0]).toBe(order[1]);
    });

    test('casse au vainqueur (mode match)', async ({ page }) => {
      test.skip(!g.rotation, 'pas de mode individuel à 3+');
      await setNumber(page, 2, 3);
      await addGuests(page, ['Alice', 'Bob', 'Carl']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Vainqueur').click();
      await btn(page, '🏆 Lancer le match !').click();

      const order = await playOrder(page);
      const winner = order[2];
      await btn(page, '🏆 Le vainqueur est…').click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: new RegExp(winner) })
        .click();
      await btn(page, 'Partie suivante →').click();
      expect((await playOrder(page))[0]).toBe(winner);
    });

    test('rejouer : la casse alterne, quel que soit le vainqueur', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await btn(page, '🎱 Lancer la partie !').click();
      const breaker = page.locator('.team-card-breaker .team-label');
      // Plusieurs parties de suite : la casse change de côté à chaque fois
      let prev = await breaker.innerText();
      for (const winner of ['Alice', 'Alice', 'Bob', 'Alice']) {
        await btn(page, `🏆 ${winner}`).click();
        await btn(page, '🔄 Rejouer').click();
        const now = await breaker.innerText();
        expect(now).not.toBe(prev);
        prev = now;
      }
    });

    test('retour à l’accueil : confirmation, puis abandon', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Lancer le match !').click();
      expect((await matchState(page)).isActive).toBe(true);

      await btn(page, 'Accueil').click();
      await expect(page.getByText('Abandonner la partie et revenir à l')).toBeVisible();
      await btn(page, 'Continuer').click();
      await expect(page.getByRole('heading', { name: new RegExp(g.title, 'i') })).toBeVisible();

      await btn(page, 'Accueil').click();
      await btn(page, 'Abandonner').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      expect((await matchState(page)).isActive).toBe(false);
    });

    test('match joué jusqu’au bout : récap final, puis rejouer un match', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Lancer le match !').click();

      await btn(page, '🏆 Alice').click();
      await btn(page, 'Partie suivante →').click();
      await btn(page, '🏆 Alice').click();
      // Match gagné avant la dernière manche
      await expect(page.getByText('Alice remporte le match !')).toBeVisible();
      await btn(page, 'Terminer le match →').click();
      await expect(page.getByText('Match terminé !')).toBeVisible();
      expect(await history(page)).toHaveLength(2);

      await btn(page, '🔄 Rejouer un match').click();
      const m = await matchState(page);
      expect(m).toMatchObject({ isActive: true, gameId: g.id, currentGame: 1, results: [] });
      expect(m.matchScores).toEqual({ Alice: 0, Bob: 0 });
      await expect(btn(page, '🏆 Alice')).toBeVisible();
    });

    test('match fini, retour à l’accueil : rien à reprendre', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Ordre aléatoire').click();
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Lancer le match !').click();
      await btn(page, '🏆 Alice').click();
      await btn(page, 'Partie suivante →').click();
      await btn(page, '🏆 Alice').click();
      await btn(page, 'Terminer le match →').click();
      await btn(page, MATCH_HOME).click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      await expect(page.getByText('Partie en cours')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('pool_party_saved_game'))).toBeNull();
    });

    test('match abandonné depuis le récap, puis quitter', async ({ page }) => {
      await addGuests(page, ['Alice', 'Bob']);
      await switchAfter(page, 'Mode match').click();
      await btn(page, '🏆 Lancer le match !').click();
      await btn(page, '🏆 Bob').click();

      await btn(page, 'Abandonner le match').click();
      await btn(page, 'Abandonner').click();
      await expect(page.getByText('Match abandonné')).toBeVisible();
      await btn(page, '🏠 Accueil').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      expect((await matchState(page)).isActive).toBe(false);
      expect(await history(page)).toHaveLength(1);
    });

    test('bouton règles : ouvre les règles du jeu', async ({ page }) => {
      await btn(page, '🎱 Lancer la partie !').click();
      await btn(page, 'Règles').click();
      await expect(page.getByRole('heading', { name: g.rules }).first()).toBeVisible();
    });
  });
}
