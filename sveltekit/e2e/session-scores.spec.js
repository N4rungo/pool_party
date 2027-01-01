// Squelette commun d'une partie pour les jeux à score (Chicago, 14-1, carambole,
// Killer, Cut Throat, Casin, 5 Ball, Snooker) : rejouer, retour à l'accueil,
// mode match (récap, annulation, partie suivante, abandon), rechargement.
// Écrit avant leur passage au contrôleur de partie, pour le protéger.
import {
  test,
  expect,
  history,
  matchState,
  btn,
  switchAfter,
  addGuests,
  setNumber,
  undoBtn
} from './fixtures.js';

/** Répète `step` jusqu'à l'ouverture d'une fenêtre (victoire ou récap). */
async function untilDialog(page, step, max = 60) {
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < max && !(await dialog.isVisible()); i++) await step();
  await expect(dialog).toBeVisible();
}

/** Setup en 3 écrans (réglage, joueurs, options) : Alice et Bob, ordre saisi. */
async function setup3(page, { match, configure = async () => {}, ordered = true }) {
  await configure(page);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  if (ordered) await switchAfter(page, 'Ordre aléatoire').click();
  if (match) await switchAfter(page, 'Mode match').click();
  await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
  return 'Alice';
}

const CASIN_ACTIONS = [
  '🎯 Direct',
  '🔓 Libre',
  '🔴 Rouge',
  '1️⃣ 1 bande',
  '2️⃣ 2 bandes',
  '3️⃣ 3 bandes',
  '↩️ Bande avant',
  '✋ Main gauche',
  '🌀 Casin'
];
/** Casin : le joueur actif joue la première action encore possible (pas deux fois de suite la même). */
async function casinAction(page) {
  for (const a of CASIN_ACTIONS) {
    const b = btn(page, a);
    if (await b.isEnabled()) return b.click();
  }
  // seule reste l'action qu'on vient de jouer : coup libre pour la débloquer
  await btn(page, '↺ Coup libre').click();
}

/** 5 Ball : un tour avec ces billes, puis validation. */
async function fiveTurn(page, balls) {
  for (let b of balls) {
    // la bille de 4 jouable : l'autre est la cue ball du tour
    if (b === 'Jaune (4)' && (await btn(page, b).isDisabled())) b = 'Blanche (4)';
    await btn(page, b).click();
  }
  await page.locator('.fb-validate').click();
}
/**
 * 5 Ball : le joueur actif descend sa cible à 0 pile (tours de 13 max,
 * toujours avec la rouge), l'adversaire passe ses tours sans marquer.
 */
async function fiveWin(page, target) {
  const full = ['Rouge (2)', 'Bleue (6)', 'Jaune (4)', 'Verte (1)'];
  const last = { 8: ['Rouge (2)', 'Bleue (6)'], 12: ['Rouge (2)', 'Bleue (6)', 'Jaune (4)'] };
  let left = target;
  while (left > 13) {
    await fiveTurn(page, full);
    await fiveTurn(page, []);
    left -= 13;
  }
  await fiveTurn(page, last[left]);
}

/** Snooker : le joueur actif empoche tout (rouge + noire, puis les couleurs). */
async function snookerClear(page) {
  const ball = (l) => page.getByRole('button', { name: new RegExp(`^${l}\\b`) });
  while ((await ball('Rouge').count()) && (await ball('Rouge').isEnabled())) {
    await ball('Rouge').click();
    await ball('Noire').click();
  }
  for (const c of ['Jaune', 'Verte', 'Marron', 'Bleue', 'Rose', 'Noire']) await ball(c).click();
}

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
      const toast = page.getByText(/commence\s!/).last();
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
  },
  {
    id: 'killer',
    title: 'KILLER',
    // 2 vies (4 par défaut)
    start: (page, { match }) => setup3(page, { match, configure: (p) => setNumber(p, 4, 2) }),
    // le joueur actif réussit, l'adversaire rate, jusqu'à son élimination
    win: (page) =>
      untilDialog(page, async () => {
        await btn(page, '✅ Tir réussi').click();
        await btn(page, '❌ Tir raté').click();
      }),
    redo: (page) => btn(page, '❌ Tir raté').click()
  },
  {
    id: 'cutthroat',
    title: 'CUTTHROAT',
    // 2 joueurs (3 par défaut)
    start: (page, { match }) =>
      setup3(page, { match, ordered: false, configure: (p) => setNumber(p, 3, 2) }),
    // à 2 : 1-7 pour le premier joueur, 9-15 pour le second (la 8 est retirée)
    win: async (page) => {
      for (const n of [15, 14, 13, 12, 11, 10, 9]) await btn(page, `Bille ${n}`).click();
    },
    redo: (page) => btn(page, 'Bille 9').click()
  },
  {
    id: 'casin',
    title: 'CASIN',
    // X = 1 (2 par défaut)
    start: (page, { match }) => setup3(page, { match, configure: (p) => setNumber(p, 2, 1, 1) }),
    win: (page) => untilDialog(page, () => casinAction(page)),
    redo: (page) => casinAction(page)
  },
  {
    id: 'fiveball',
    title: '5-Ball',
    // cible 21 (51 par défaut, et après un rechargement)
    start: (page, { match }) =>
      setup3(page, { match, configure: (p) => setNumber(p, 51, 21, 1, 10) }),
    win: (page) => fiveWin(page, 21),
    redo: (page) => fiveTurn(page, ['Rouge (2)', 'Bleue (6)'])
  },
  {
    id: 'snooker',
    title: 'SNOOKER',
    // mode rapide (6 rouges) ; 15 rouges après un rechargement
    start: async (page, { match }) => {
      await btn(page, 'Suivant →').click();
      await addGuests(page, ['Alice', 'Bob']);
      await btn(page, 'Suivant →').click();
      await switchAfter(page, 'Mode rapide').click();
      await switchAfter(page, 'Ordre aléatoire').click();
      if (match) await switchAfter(page, 'Mode match').click();
      await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
      return 'Alice';
    },
    win: (page) => snookerClear(page),
    redo: (page) => page.getByRole('button', { name: /^Noire\b/ }).click()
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
  /** Partie neuve : score à zéro affiché, ou rien à annuler. */
  const fresh = async (page) => {
    if (g.zero) return expect(page.getByText(g.zero('Alice')).first()).toBeVisible();
    if (g.target) return expect(page.getByText(`0 / ${g.target}`).first()).toBeVisible();
    await expect(undoBtn(page)).toBeDisabled();
  };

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
      await fresh(page);
      expect(await history(page)).toHaveLength(1);
    });

    test('nouveau jeu depuis la victoire : retour à l’accueil', async ({ page }) => {
      await start(page, { match: false });
      await win(page);
      await btn(page, '🏠 Accueil').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
    });

    test('retour à l’accueil : confirmation, puis abandon', async ({ page }) => {
      await start(page, { match: true });
      await btn(page, 'Accueil').click();
      await btn(page, 'Continuer').click();
      await expect(page.getByRole('heading', { name: new RegExp(g.title, 'i') })).toBeVisible();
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
      await btn(page, '🏠 Accueil').click();
      await expect(page).toHaveURL(/\/pool_party\/$/);
      expect(await history(page)).toHaveLength(2);
    });

    test('match en cours : un rechargement de page reprend la partie du match', async ({
      page
    }) => {
      await start(page, { match: true });
      await win(page);
      await btn(page, 'Partie suivante →').click();
      const before = await matchState(page);
      await page.reload();
      await expect(page.getByText('▶ Partie reprise')).toBeVisible();
      await expect(page.getByRole('heading', { name: new RegExp(g.title, 'i') })).toBeVisible();
      const after = await matchState(page);
      expect(after).toMatchObject({
        isActive: true,
        currentGame: 2,
        matchScores: before.matchScores
      });
      // La partie reprend avec ses réglages (cible, vies, X, nombre de rouges…).
      await win(page);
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
      await btn(page, '🔄 Rejouer un match').click();
      const again = await matchState(page);
      expect(again).toMatchObject({ isActive: true, gameId: g.id, currentGame: 1, results: [] });
      expect(Object.values(again.matchScores)).toEqual([0, 0]);
    });
  });
}

test('14-1 en match : meilleur break de chaque partie dans les récaps', async ({ page }) => {
  const g = GAMES.find((x) => x.id === 'straightpool');
  await page.goto(g.id);
  await startBreakGame(page, g, { match: true });
  // Alice : un break de 3, puis Bob un break de 4, puis Alice finit (break de 7)
  for (let i = 0; i < 3; i++) await btn(page, '+').click();
  await btn(page, 'Suivant →').click();
  for (let i = 0; i < 4; i++) await btn(page, '+').click();
  await btn(page, 'Suivant →').click();
  for (let i = 0; i < 7; i++) await btn(page, '+').click();
  await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
  expect((await matchState(page)).results[0].breaks).toEqual({ Alice: 7, Bob: 4 });
  // entre deux parties : victoires et break de la partie sur la même ligne
  await expect(page.getByText('1 victoire · 🏅 7')).toBeVisible();
  await expect(page.getByText('0 victoire · 🏅 4')).toBeVisible();

  // récap final : grille des breaks, meilleur break du match au classement
  await btn(page, 'Abandonner le match').click();
  await btn(page, 'Abandonner').click();
  await expect(page.getByText('Match abandonné')).toBeVisible();
  await expect(page.getByText('1 / 1 · 🏅 7')).toBeVisible();
  await expect(page.locator('.grid-game-cell.win-cell')).toHaveText('7');
});
