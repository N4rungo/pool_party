// Partie continuée après le premier vainqueur (jeux à score à atteindre,
// 3 joueurs ou plus) : places suivantes, tour des arrivés sauté, historique.
import {
  test,
  expect,
  btn,
  history,
  matchState,
  addGuests,
  setNumber,
  switchAfter,
  undoBtn
} from './fixtures.js';

const CONTINUE_2 = '▶ Continuer pour la 2e place';

/** Carambole à 3 (Alice, Bob, Chloé dans l'ordre), cible 5. */
async function carom3(page, { match = false } = {}) {
  await page.goto('carom');
  await setNumber(page, 2, 3);
  await setNumber(page, 20, 5, 1, 5);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Chloé']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  if (match) await switchAfter(page, 'Mode match').click();
  await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
}
const footer = (page) => page.locator('.game-layout-footer');
const plus = (page, n = 1) =>
  (async () => {
    for (let i = 0; i < n; i++) await footer(page).getByRole('button', { name: '+' }).click();
  })();
const pass = (page) => footer(page).getByRole('button', { name: 'Suivant →' }).click();
/** C'est au tour de ce joueur (carte du joueur actif). */
const turnOf = (page, name) => expect(page.locator('[aria-current="true"]')).toContainText(name);

test('à 3 : continuer pour la 2e place, le 1er ne joue plus', async ({ page }) => {
  await carom3(page);
  await plus(page, 5); // Alice gagne
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Alice');
  await btn(page, CONTINUE_2).click();

  // Alice est sautée : Bob, Chloé, Bob…
  await turnOf(page, 'Bob');
  await expect(undoBtn(page)).toBeDisabled();
  await pass(page);
  await turnOf(page, 'Chloé');
  await pass(page);
  await turnOf(page, 'Bob');
  await pass(page);
  await plus(page, 5); // Chloé 2e, Bob 3e d'office

  await expect(dialog).toContainText('Chloé');
  await expect(dialog).toContainText('termine 2e');
  await expect(dialog).toContainText('🥈');
  await expect(btn(page, /Continuer pour/)).toHaveCount(0);
  let [e] = await history(page);
  expect(e.winners).toEqual(['Alice']);
  expect(e.places).toEqual(['Alice', 'Chloé', 'Bob']);
  expect(e.scores).toMatchObject({ Alice: 5, Chloé: 5, Bob: 0 });

  // annuler la 2e place : retour en jeu, historique d'avant
  await btn(page, '↩ Annuler le dernier coup').click();
  await turnOf(page, 'Chloé');
  [e] = await history(page);
  expect(e.places).toEqual(['Alice']);
  expect(e.scores.Chloé).toBe(0);
  await plus(page, 1);
  await expect(dialog).toContainText('termine 2e');
  expect((await history(page))[0].places).toEqual(['Alice', 'Chloé', 'Bob']);
  expect(await history(page)).toHaveLength(1);
  await btn(page, '🔄 Rejouer').click();
  await turnOf(page, 'Alice');
});

test('à 2 joueurs : pas de choix « Continuer »', async ({ page }) => {
  await page.goto('carom');
  await setNumber(page, 20, 5, 1, 5);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await plus(page, 5);
  await expect(page.getByRole('dialog')).toContainText('Alice');
  await expect(btn(page, /Continuer pour/)).toHaveCount(0);
  expect((await history(page))[0].places).toEqual(['Alice', 'Bob']);
});

test('partie continuée : reprise après rechargement, toujours la même entrée', async ({ page }) => {
  await carom3(page);
  await plus(page, 5);
  await btn(page, CONTINUE_2).click();
  await plus(page, 2); // Bob : 2
  await page.reload();
  await expect(page.getByText('▶ Partie reprise')).toBeVisible();
  await turnOf(page, 'Bob');
  await plus(page, 3);
  await expect(page.getByRole('dialog')).toContainText('termine 2e');
  const h = await history(page);
  expect(h).toHaveLength(1);
  expect(h[0].places).toEqual(['Alice', 'Bob', 'Chloé']);
});

test('en match : continuer depuis le récap, puis retour au récap', async ({ page }) => {
  await carom3(page, { match: true });
  await plus(page, 5);
  await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
  await btn(page, CONTINUE_2).click();
  await turnOf(page, 'Bob');
  await plus(page, 5);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('termine 2e');
  await btn(page, '🏆 Retour au récap du match').click();
  await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
  // le match ne compte que le vainqueur de la partie
  expect((await matchState(page)).matchScores).toEqual({ Alice: 1, Bob: 0, Chloé: 0 });
  await btn(page, 'Partie suivante →').click();
  expect((await matchState(page)).currentGame).toBe(2);
  // nouvelle partie : personne n'est arrivé
  await expect(page.locator('.sp-player-card.finished')).toHaveCount(0);
});

// ── Les autres jeux à score à atteindre ─────────────────────────────────

/** Mise en place à 3 joueurs (Alice, Bob, Chloé, dans l'ordre). */
async function setup3(page, id, configure) {
  await page.goto(id);
  await setNumber(page, 2, 3);
  await configure(page);
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Chloé']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
}

/** Le joueur actif gagne ; l'écran de victoire s'ouvre. */
const untilDialog = async (page, step) => {
  for (let i = 0; i < 40 && !(await page.getByRole('dialog').count()); i++) await step();
};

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
async function casinAction(page) {
  for (const a of CASIN_ACTIONS) {
    const b = btn(page, a);
    if (await b.isEnabled()) return b.click();
  }
}

/** 5-Ball : un tour avec ces billes (la bille de 4 jouable), puis validation. */
async function fiveTurn(page, balls) {
  for (let b of balls) {
    if (b === 'Jaune (4)' && (await btn(page, b).isDisabled())) b = 'Blanche (4)';
    await btn(page, b).click();
  }
  await page.locator('.fb-validate').click();
}

const GAMES = [
  {
    id: '14-1',
    path: 'straightpool',
    configure: (p) => setNumber(p, 50, 10, 1, 10),
    win: (page) => untilDialog(page, () => footer(page).getByRole('button', { name: '+' }).click()),
    pass: (page) => footer(page).getByRole('button', { name: 'Suivant →' }).click()
  },
  {
    id: 'Casin',
    path: 'casin',
    configure: (p) => setNumber(p, 2, 1, 1),
    win: (page) => untilDialog(page, () => casinAction(page)),
    pass: (page) => btn(page, 'Suivant →').click()
  },
  {
    id: '5-Ball',
    path: 'fiveball',
    configure: (p) => setNumber(p, 51, 21, 1, 10),
    // 21 = 13 + 8 ; les autres passent entre les deux tours
    win: async (page, others) => {
      await fiveTurn(page, ['Rouge (2)', 'Bleue (6)', 'Jaune (4)', 'Verte (1)']);
      for (let i = 0; i < others; i++) await fiveTurn(page, []);
      await fiveTurn(page, ['Rouge (2)', 'Bleue (6)']);
    },
    pass: (page) => fiveTurn(page, [])
  }
];

for (const g of GAMES) {
  test(`${g.id} à 3 : places, joueur arrivé grisé et sauté`, async ({ page }) => {
    await setup3(page, g.path, g.configure);
    await g.win(page, 2); // Alice
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Alice');
    await btn(page, CONTINUE_2).click();
    await expect(page.locator('.finished')).toHaveCount(1);
    await expect(page.locator('.finished')).toContainText('🥇');

    await turnOf(page, 'Bob');
    await g.pass(page);
    await turnOf(page, 'Chloé');
    await g.win(page, 1); // Chloé, Bob passe entre ses tours
    await expect(dialog).toContainText('Chloé');
    await expect(dialog).toContainText('termine 2e');
    const [e] = await history(page);
    expect(e.winners).toEqual(['Alice']);
    expect(e.places).toEqual(['Alice', 'Chloé', 'Bob']);
  });
}
