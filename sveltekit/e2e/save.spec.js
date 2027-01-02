/**
 * Sauvegarde de la partie en cours : après un rechargement (app fermée,
 * téléphone redémarré…), on retrouve la partie là où on l'avait laissée.
 */
import {
  test,
  expect,
  history,
  matchState,
  btn,
  addGuests,
  undoBtn,
  switchAfter,
  setNumber,
  re,
  TEAM_A
} from './fixtures.js';

const saved = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pool_party_saved_game') ?? 'null'));

/** Recharge la page et attend le toast de reprise. */
async function reloadAndResume(page) {
  await page.reload();
  await expect(page.getByText('▶ Partie reprise')).toBeVisible();
}

test.describe('chicago', () => {
  const ball = (page, n) => btn(page, `Bille ${n}`);

  async function start(page) {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await btn(page, '🎱 Lancer la partie !').click();
    const toast = page.getByText(/commence\s!/);
    await expect(toast).toBeVisible();
    return (await toast.innerText()).includes('Alice') ? 'Alice' : 'Bob';
  }

  test('reprise après rechargement, annulation comprise', async ({ page }) => {
    const first = await start(page);
    await ball(page, 15).click();
    await ball(page, 14).click();
    await reloadAndResume(page);
    await expect(page.getByText(`${first} 29 / 61`)).toBeVisible();
    await expect(ball(page, 15)).toBeDisabled();

    // l'historique des coups a suivi : on peut encore annuler
    await undoBtn(page).click();
    await expect(page.getByText(`${first} 15 / 61`)).toBeVisible();
    await expect(ball(page, 14)).toBeEnabled();
  });

  test('fin de partie : plus de sauvegarde, historique normal', async ({ page }) => {
    const first = await start(page);
    for (const n of [15, 14, 13, 12]) await ball(page, n).click();
    await reloadAndResume(page);
    await ball(page, 7).click();
    await expect(page.getByRole('dialog')).toContainText(first);
    expect(await saved(page)).toBeNull();
    expect((await history(page)).length).toBe(1);

    // annuler la victoire remet la sauvegarde
    await btn(page, '↩ Annuler le dernier coup').click();
    await expect.poll(() => saved(page)).not.toBeNull();
  });

  test('abandon par le bouton accueil : plus de sauvegarde', async ({ page }) => {
    await start(page);
    await ball(page, 15).click();
    await page.locator('.btn-home').click();
    await btn(page, 'Abandonner').click();
    await expect(page).toHaveURL(/\/pool_party\/$/);
    expect(await saved(page)).toBeNull();
  });
});

test.describe('accueil', () => {
  async function startChicago(page) {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await btn(page, '🎱 Lancer la partie !').click();
    await btn(page, 'Bille 15').click();
  }
  const banner = (page) => page.locator('.saved-game');

  test('pas de bandeau sans partie en cours', async ({ page }) => {
    await page.goto('');
    await expect(page.getByText('On joue à quoi ?')).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
  });

  test('bandeau « Partie en cours » : reprendre', async ({ page }) => {
    await startChicago(page);
    await page.goto(''); // app fermée puis rouverte sur l'accueil
    await expect(banner(page)).toContainText('Partie en cours');
    await expect(banner(page)).toContainText('Chicago');
    // ordre de jeu tiré au sort
    await expect(banner(page)).toContainText(/Alice, Bob|Bob, Alice/);
    await banner(page).getByRole('link').click();
    await expect(page.getByText('▶ Partie reprise')).toBeVisible();
    await expect(btn(page, 'Bille 15')).toBeDisabled();
  });

  test('bandeau « Partie en cours » : abandonner', async ({ page }) => {
    await startChicago(page);
    await page.goto('');
    await btn(page, 'Abandonner la partie en cours').click();
    await expect(page.getByRole('dialog')).toContainText('Abandonner la partie de Chicago ?');
    await btn(page, 'Continuer').click();
    await expect(banner(page)).toBeVisible();
    await btn(page, 'Abandonner la partie en cours').click();
    await btn(page, 'Abandonner').click();
    await expect(banner(page)).toHaveCount(0);
    expect(await saved(page)).toBeNull();

    // le jeu repart de zéro
    await page.goto('chicago');
    await expect(btn(page, '🎱 Lancer la partie !')).toBeVisible();
  });
});

test.describe('jeux « vainqueur »', () => {
  test('9 ball : reprise, puis victoire normale', async ({ page }) => {
    await page.goto('nineball');
    await addGuests(page, ['Alice', 'Bob']);
    await btn(page, '🎱 Lancer la partie !').click();
    await reloadAndResume(page);
    await btn(page, '🏆 Bob').click();
    await expect(page.getByRole('dialog')).toContainText('Bob');
    const [e] = await history(page);
    expect(e).toMatchObject({ gameId: 'nineball', winners: ['Bob'] });
  });

  test('pool en équipes : les équipes sont reprises', async ({ page }) => {
    await page.goto('pool');
    await setNumber(page, 2, 3);
    await addGuests(page, ['Alice', 'Bob', 'Carl']);
    await btn(page, '🎱 Lancer la partie !').click();
    await reloadAndResume(page);
    await btn(page, re('^🏆 ', TEAM_A, '$')).click();
    await expect(page.getByRole('dialog')).toContainText('Alice & Carl');
  });

  test('match : la partie 2 reprend dans le même match', async ({ page }) => {
    await page.goto('nineball');
    await addGuests(page, ['Alice', 'Bob']);
    await switchAfter(page, 'Ordre aléatoire').click();
    await switchAfter(page, 'Mode match').click();
    await btn(page, '🏆 Lancer le match !').click();
    await btn(page, '🏆 Alice').click();
    await btn(page, 'Partie suivante →').click();
    await reloadAndResume(page);
    expect(await saved(page)).toMatchObject({ gameId: 'nineball', matchGame: 2 });
    await btn(page, '🏆 Alice').click();
    await expect(page.getByText('Partie 2/3 terminée')).toBeVisible();
    expect((await matchState(page)).matchScores).toEqual({ Alice: 2, Bob: 0 });
  });

  test('sauvegarde d’un autre match : ignorée', async ({ page }) => {
    await page.goto('nineball');
    await addGuests(page, ['Alice', 'Bob']);
    await btn(page, '🎱 Lancer la partie !').click();
    // un match a été lancé depuis (autre onglet…) : la sauvegarde ne colle plus
    await page.evaluate(() => {
      const m = { isActive: true, gameId: 'nineball', totalGames: 3, currentGame: 1 };
      localStorage.setItem(
        'pool_party_match',
        JSON.stringify({ ...m, players: ['X', 'Y'], results: [], matchScores: { X: 0, Y: 0 } })
      );
    });
    await page.reload();
    await expect(btn(page, '🎱 Lancer la partie !')).toBeVisible();
    await expect(page.getByText('▶ Partie reprise')).toHaveCount(0);
    expect(await saved(page)).toBeNull();
  });
});

test('14-1 : score et tour repris', async ({ page }) => {
  await page.goto('straightpool');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  for (let i = 0; i < 3; i++) await btn(page, '+').click();
  await btn(page, 'Suivant →').click();
  await reloadAndResume(page);
  await expect(page.getByText('3 / 50')).toBeVisible();
  await expect(page.getByText('Tour de Bob').first()).toBeVisible();
  await undoBtn(page).click();
  await expect(page.getByText('Tour de Alice').first()).toBeVisible();
});

test('casin : actions faites reprises', async ({ page }) => {
  await page.goto('casin');
  await setNumber(page, 2, 1, 1); // X = 1 : une réussite suffit
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await btn(page, '🎯 Direct').click();
  await reloadAndResume(page);
  await expect(page.getByText('Alice 1 / 9')).toBeVisible();
});

test('cutthroat : billes empochées reprises', async ({ page }) => {
  await page.goto('cutthroat');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob', 'Carl']);
  await btn(page, 'Suivant →').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await btn(page, 'Bille 1').click();
  await btn(page, 'Bille 6').click();
  await reloadAndResume(page);
  await expect(btn(page, 'Bille 1')).toBeDisabled();
  await expect(btn(page, 'Bille 6')).toBeDisabled();
  await expect(btn(page, 'Bille 2')).toBeEnabled();
});

test('5 ball : score repris', async ({ page }) => {
  await page.goto('fiveball');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await btn(page, 'Rouge (2)').click();
  await btn(page, 'Bleue (6)').click();
  await page.locator('.fb-validate').click();
  await reloadAndResume(page);
  await expect(page.getByText(/Alice 43\/ 51/)).toBeVisible();
});

test('killer : vies et tour repris', async ({ page }) => {
  await page.goto('killer');
  await btn(page, 'Suivant →').click();
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, 'Suivant →').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await btn(page, '❌ Tir raté').click();
  await reloadAndResume(page);
  await expect(page.getByText(/^Tour de Bob/)).toBeVisible();
  await undoBtn(page).click();
  await expect(page.getByText(/^Tour de Alice/)).toBeVisible();
});

test.describe('snooker', () => {
  const ball = (page, label) => page.getByRole('button', { name: new RegExp(`^${label}\\b`) });
  const banner = (page) => page.locator('.snk-active-info');

  async function start(page) {
    await page.goto('snooker');
    await btn(page, 'Suivant →').click();
    await btn(page, 'Suivant →').click();
    await switchAfter(page, 'Mode rapide').click();
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
  }

  test('break repris', async ({ page }) => {
    await start(page);
    await ball(page, 'Rouge').click();
    await ball(page, 'Noire').click();
    await reloadAndResume(page);
    await expect(banner(page)).toContainText('Break : 8');
    await expect(banner(page)).toContainText('Rouges restantes : 5');
  });

  test('égalité en fin de frame : la question est reposée', async ({ page }) => {
    await start(page);
    const pot = async (...labels) => {
      for (const l of labels) await ball(page, l).click();
    };
    await pot('Rouge', 'Noire', 'Rouge', 'Noire', 'Rouge', 'Noire');
    await btn(page, 'Suivant →').click();
    await pot('Rouge', 'Rose', 'Rouge', 'Rose', 'Rouge', 'Rose', 'Jaune');
    await btn(page, 'Suivant →').click();
    await pot('Verte', 'Marron', 'Bleue');
    await btn(page, 'Suivant →').click();
    await pot('Rose', 'Noire');
    await expect(page.getByRole('dialog')).toContainText('Égalité');
    await reloadAndResume(page);
    await expect(page.getByRole('dialog')).toContainText('Égalité');
  });
});

test('RDS : niveau et décision en attente repris', async ({ page }) => {
  await page.goto('rds');
  await btn(page, '🎱 Lancer la partie !').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Compris' }).click();
  await btn(page, '✅ Rack réussi').click();
  await btn(page, '✅ Rack réussi').click();
  await expect(page.getByRole('dialog')).toContainText('2 racks sur 3');
  await reloadAndResume(page);
  await expect(page.getByRole('dialog')).toContainText('2 racks sur 3');
  await btn(page, '⬆️ Niveau suivant').click();
  await expect(page.getByText('Niveau 2', { exact: true })).toBeVisible();
});
