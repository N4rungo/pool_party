// Squelette commun d'une partie pour les jeux à score (Chicago, 14-1, carambole) :
// rejouer, retour à l'accueil, mode match (récap, annulation, partie suivante,
// abandon). Écrit avant leur passage au contrôleur de partie, pour le protéger.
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

/**
 * Chaque jeu : comment le lancer (avec ou sans match) et comment faire gagner
 * le joueur dont c'est le tour. `start` renvoie le nom du premier joueur.
 */
const GAMES = [
  {
    id: 'chicago',
    title: 'CHICAGO',
    async start(page, { match }) {
      await addGuests(page, ['Alice', 'Bob']);
      if (match) await switchAfter(page, 'Mode match').click();
      await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
      const toast = page.getByText(/commence !/).last();
      await expect(toast).toBeVisible();
      return (await toast.innerText()).includes('Alice') ? 'Alice' : 'Bob';
    },
    async win(page) {
      for (const n of [15, 14, 13, 12, 7]) await btn(page, `Bille ${n}`).click();
    },
    // rejoue le coup décisif après son annulation
    redo: (page) => btn(page, 'Bille 7').click(),
    zero: (name) => `${name} 0 / 61`
  },
  {
    id: 'straightpool',
    title: '14-1',
    defaultTarget: 50,
    step: 10,
    target: 10
  },
  {
    id: 'carom',
    title: 'CARAMBOLE',
    defaultTarget: 20,
    step: 5,
    target: 5
  }
];

/** Setup en 3 étapes des jeux à breaks (14-1, carambole), cible commune. */
async function startBreakGame(page, g, { match }) {
  await setNumber(page, g.defaultTarget, g.target, 1, g.step);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  if (match) await switchAfter(page, 'Mode match').click();
  await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
  await expect(page.getByText('Tour de Alice').first()).toBeVisible();
  return 'Alice';
}

for (const g of GAMES) {
  const start = g.start ?? ((page, opts) => startBreakGame(page, g, opts));
  const win =
    g.win ??
    (async (page) => {
      for (let i = 0; i < g.target; i++) await btn(page, '+').click();
    });
  const redo = g.redo ?? ((page) => btn(page, '+').click());
  /** Texte du score à zéro d'un joueur. */
  const zero = g.zero ?? (() => `0 / ${g.target}`);

  test.describe(`${g.id} — session`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(g.id);
    });

    test('victoire, puis rejouer : nouvelle partie à zéro', async ({ page }) => {
      const first = await start(page, { match: false });
      await win(page);
      await expect(page.getByRole('dialog')).toContainText(first);
      expect(await history(page)).toHaveLength(1);

      await btn(page, '🔄 Rejouer').click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.getByText(zero('Alice')).first()).toBeVisible();
      expect(await history(page)).toHaveLength(1);
    });

    test('nouveau jeu depuis la victoire : retour à l’accueil', async ({ page }) => {
      await start(page, { match: false });
      await win(page);
      await btn(page, '⚙️ Nouveau jeu').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
    });

    test('retour à l’accueil : confirmation, puis abandon', async ({ page }) => {
      await start(page, { match: true });
      await btn(page, 'Accueil').click();
      await btn(page, 'Continuer').click();
      await expect(page.getByRole('heading', { name: new RegExp(g.title) })).toBeVisible();
      await btn(page, 'Accueil').click();
      await btn(page, 'Abandonner').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      expect((await matchState(page)).isActive).toBe(false);
    });

    test('match : récap, annulation, partie suivante, abandon', async ({ page }) => {
      const first = await start(page, { match: true });
      const other = first === 'Alice' ? 'Bob' : 'Alice';
      await win(page);
      await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
      expect((await matchState(page)).matchScores).toEqual({ [first]: 1, [other]: 0 });

      // annulation depuis le récap : retour en jeu, match et historique reviennent en arrière
      await btn(page, '↩ Annuler le dernier coup').click();
      await expect(page.getByText('Partie 1/3 terminée')).toBeHidden();
      expect((await matchState(page)).matchScores).toEqual({ [first]: 0, [other]: 0 });
      expect(await history(page)).toEqual([]);

      await redo(page);
      await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
      await btn(page, 'Partie suivante →').click();
      await expect(page.getByText('Partie 1/3 terminée')).toBeHidden();
      expect((await matchState(page)).currentGame).toBe(2);

      await win(page);
      await expect(page.getByText('Partie 2/3 terminée')).toBeVisible();
      await btn(page, 'Abandonner le match').click();
      await btn(page, 'Abandonner').click();
      await expect(page.getByText('Match abandonné')).toBeVisible();
      await btn(page, 'Quitter').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      expect(await history(page)).toHaveLength(2);
    });

    test('match en cours : un rechargement de page relance une partie du match', async ({
      page
    }) => {
      await start(page, { match: true });
      await win(page);
      await btn(page, 'Partie suivante →').click();
      const before = await matchState(page);
      await page.reload();
      await expect(page.getByRole('heading', { name: new RegExp(g.title) })).toBeVisible();
      const after = await matchState(page);
      expect(after).toMatchObject({
        isActive: true,
        currentGame: 2,
        matchScores: before.matchScores
      });
      // Limite connue : les jeux à breaks reprennent avec la cible par défaut
      // (la cible personnalisée n'est pas conservée au rechargement).
      if (g.defaultTarget) {
        await expect(page.getByText(`0 / ${g.defaultTarget}`).first()).toBeVisible();
        for (let i = 0; i < g.defaultTarget; i++) await btn(page, '+').click();
      } else {
        await win(page);
      }
      await expect(page.getByText('Partie 2/3 terminée')).toBeVisible();
      expect(await history(page)).toHaveLength(2);
    });

    test('match joué jusqu’au bout, puis rejouer un match', async ({ page }) => {
      await start(page, { match: true });
      // Le joueur dont c'est le tour gagne chaque partie, jusqu'à ce qu'un
      // joueur ait 2 victoires (avant ou à la 3e partie).
      for (let n = 1; n <= 3; n++) {
        await win(page);
        await expect(page.getByText(`Partie ${n}/3 terminée`)).toBeVisible();
        const { matchScores } = await matchState(page);
        const leader = Object.keys(matchScores).find((k) => matchScores[k] === 2);
        if (leader) {
          if (n < 3) await expect(page.getByText(`${leader} remporte le match !`)).toBeVisible();
          break;
        }
        await btn(page, 'Partie suivante →').click();
      }
      await btn(page, /^(Terminer le match|Voir le récap final) →$/).click();
      await expect(page.getByText('Match terminé !')).toBeVisible();
      await btn(page, 'Rejouer un match').click();
      const again = await matchState(page);
      expect(again).toMatchObject({ isActive: true, gameId: g.id, currentGame: 1, results: [] });
      expect(Object.values(again.matchScores)).toEqual([0, 0]);
    });
  });
}
