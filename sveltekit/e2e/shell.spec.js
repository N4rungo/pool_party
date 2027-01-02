// Pages hors jeu : accueil, joueurs, statistiques, réglages.
import { test, expect, history, btn, switchAfter, setNumber } from './fixtures.js';

const ALL_GAMES = [
  'Killer',
  'Cutthroat',
  'Chicago',
  'Pool',
  '9-Ball',
  '10-Ball',
  '14-1',
  'Blackball',
  'Carambole',
  'Casin',
  '5-Ball',
  'Snooker',
  'RDS'
];

const gameLinks = (page) => page.getByRole('link', { name: /^Jouer à / });
const visibleGames = async (page) =>
  (await gameLinks(page).allInnerTexts()).map((t) => t.split('\n')[0].trim());
/** Attend que la liste des jeux affichés soit celle attendue (le rendu est asynchrone). */
const expectGames = (page, expected) => expect.poll(() => visibleGames(page)).toEqual(expected);

async function createProfiles(page, names) {
  await page.goto('players');
  for (const n of names) {
    await page.getByRole('textbox', { name: 'Nom du joueur' }).fill(n);
    await btn(page, 'Créer').click();
  }
}

test.describe('accueil', () => {
  test('bulle d’infos : installation, mode d’emploi et contact', async ({ page }) => {
    await page.goto('');
    await page.getByRole('button', { name: "Infos et mode d'emploi" }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('📲 Installer Pool Party')).toBeVisible();
    await expect(dialog.getByText('📖 Comment ça marche')).toBeVisible();
    await expect(dialog.getByText('Filtre les jeux selon le nombre de joueurs')).toBeVisible();
    await expect(
      dialog.getByRole('link', { name: 'poolparty.saint399@passinbox.com' })
    ).toHaveAttribute('href', 'mailto:poolparty.saint399@passinbox.com');
  });

  test('tous les jeux, par catégorie, et navigation vers un jeu', async ({ page }) => {
    await page.goto('');
    await expectGames(page, ALL_GAMES);
    for (const cat of [
      'Billard américain',
      'Billard anglais',
      'Billard français',
      'Snooker',
      'Entraînement'
    ]) {
      await expect(page.getByText(cat, { exact: true }).first()).toBeVisible();
    }
    await page.getByRole('link', { name: 'Jouer à Casin' }).click();
    await expect(page).toHaveURL(/\/pool_party\/casin$/);
    await expect(page.getByRole('heading', { name: 'Casin' })).toBeVisible();
  });

  test('filtres : nombre de joueurs et type de table', async ({ page }) => {
    await page.goto('');
    await btn(page, 'Filtres').click();
    await btn(page, '+').click(); // 1 joueur
    await expectGames(page, ['RDS']);
    await btn(page, '+').click();
    await btn(page, '+').click(); // 3 joueurs
    await expectGames(
      page,
      ALL_GAMES.filter((g) => g !== 'RDS')
    );
    await setNumber(page, 3, 5); // 5 joueurs : plus de Chicago
    await expectGames(
      page,
      ALL_GAMES.filter((g) => !['Chicago', 'RDS'].includes(g))
    );

    await btn(page, 'Tout afficher').click();
    await btn(page, 'Filtres').click();
    await btn(page, 'Anglais').click();
    await btn(page, 'Voir les jeux').click();
    await expectGames(page, ['Killer', 'Blackball']);

    await btn(page, 'Filtres').click();
    await btn(page, 'Tout afficher').click();
    await expectGames(page, ALL_GAMES);
  });

  test('favoris : épinglés en haut, conservés au rechargement', async ({ page }) => {
    await page.goto('');
    const snookerCard = page.getByRole('link', { name: 'Jouer à Snooker' }).locator('..');
    await snookerCard.getByRole('button', { name: 'Ajouter aux favoris' }).click();
    await expect(page.getByText('Favoris', { exact: true })).toBeVisible();
    const withFav = ['Snooker', ...ALL_GAMES.filter((g) => g !== 'Snooker')];
    await expectGames(page, withFav);
    await page.reload();
    await expectGames(page, withFav);
    await page.getByRole('button', { name: 'Retirer des favoris' }).click();
    await expectGames(page, ALL_GAMES);
  });

  test('règles d’un jeu depuis l’accueil', async ({ page }) => {
    await page.goto('');
    const card = page.getByRole('link', { name: 'Jouer à Chicago' }).locator('..');
    await card.getByRole('button', { name: 'Règles' }).click();
    await expect(page.getByText(/61/).last()).toBeVisible();
  });

  test('bouton Astuces : réduit à 💡 seulement si le titre ne tient pas', async ({ page }) => {
    // 360 px : écarts nets, quelle que soit la police (« Killer » tient
    // largement à côté du mot, « Billard américain » non)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('');
    const openRules = (name) =>
      page
        .getByRole('link', { name: `Jouer à ${name}` })
        .locator('..')
        .getByRole('button', { name: 'Règles' })
        .click();
    const tips = page.getByRole('dialog').getByRole('button', { name: '💡 Astuces' });
    const word = tips.locator('.tips-word');
    await openRules('Killer');
    await expect(word).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    // « 🎱 Billard américain » : avec le mot, le titre passerait à la ligne
    await openRules('Pool');
    await expect(tips).toBeVisible();
    await expect(word).toBeHidden();
  });

  test('règles introuvables : message traduit, sans détail technique', async ({ page }) => {
    await page.route('**/rules/**', (route) => route.fulfill({ status: 500, body: '' }));
    await page.goto('');
    const card = page.getByRole('link', { name: 'Jouer à Chicago' }).locator('..');
    await card.getByRole('button', { name: 'Règles' }).click();
    const error = page.locator('.rules-error');
    await expect(error).toHaveText(/Les règles n'ont pas pu être affichées/);
    await expect(error).not.toContainText('500');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test.describe('joueurs', () => {
  test('nom tapé sans choisir : invité, ou le profil du même nom', async ({ page }) => {
    await createProfiles(page, ['Alice']);
    await page.goto('pool');
    const inputs = page.getByPlaceholder('Rechercher ou saisir un nom…');
    // ni « Invité » ni « Enregistrer » : on passe directement au suivant
    await inputs.first().fill('Zoé');
    await inputs.nth(1).fill('alice');
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
    await btn(page, '🏆 Zoé').click();
    const [e] = await history(page);
    expect(e.players[0]).toEqual({ name: 'Zoé', profileId: null });
    expect(e.players[1]).toEqual({ name: 'Alice', profileId: expect.any(String) });
  });

  test('corriger un nom puis quitter le champ : le nom reste', async ({ page }) => {
    await page.goto('pool');
    const input = page.getByPlaceholder('Rechercher ou saisir un nom…').first();
    await input.fill('Zoé');
    await input.press('Enter');
    await btn(page, '✎').first().click();
    const edit = page.getByPlaceholder('Rechercher ou saisir un nom…').first();
    await expect(edit).toHaveValue('Zoé');
    await edit.blur();
    await expect(page.locator('.player-name', { hasText: 'Zoé' })).toBeVisible();
  });

  test('créer, renommer, refuser un doublon, supprimer (l’historique est délié)', async ({
    page
  }) => {
    await createProfiles(page, ['Alice', 'Bob']);
    await expect(page.getByText('Profils (2)')).toBeVisible();

    // jouer une partie avec le profil Alice
    await page.goto('pool');
    await page.getByPlaceholder('Rechercher ou saisir un nom…').first().click();
    await page.getByRole('button', { name: /Alice/ }).first().click();
    const guest = page.getByPlaceholder('Rechercher ou saisir un nom…').first();
    await guest.fill('Zoé');
    await guest.press('Enter');
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
    await btn(page, '🏆 Alice').click();
    let [e] = await history(page);
    expect(e.players[0].name).toBe('Alice');
    expect(e.players[0].profileId).toEqual(expect.any(String));
    expect(e.players[1]).toEqual({ name: 'Zoé', profileId: null });

    // renommer
    await page.goto('players');
    await btn(page, '✏️').first().click();
    await page.getByRole('textbox').nth(1).fill('Alicia');
    await btn(page, '✓').click();
    await expect(btn(page, 'Alicia')).toBeVisible();

    // doublon ignoré (insensible à la casse)
    await page.getByRole('textbox', { name: 'Nom du joueur' }).fill('bob');
    await btn(page, 'Créer').click();
    await expect(page.getByText('Profils (2)')).toBeVisible();

    // supprimer : la progression RDS du profil part avec lui
    const aliceId = e.players[0].profileId;
    await page.evaluate(
      (id) =>
        localStorage.setItem('pool_party_rds_progress', JSON.stringify({ [id]: { maxLevel: 4 } })),
      aliceId
    );
    await page.reload();
    await btn(page, '🗑️').first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.getByText('Profils (1)')).toBeVisible();
    [e] = await history(page);
    expect(e.players[0]).toEqual({ name: 'Alice', profileId: null });
    const rds = await page.evaluate(() => localStorage.getItem('pool_party_rds_progress'));
    expect(JSON.parse(rds)).toEqual({});
  });
});

test.describe('statistiques', () => {
  test('classement et fiche joueur après une partie', async ({ page }) => {
    await createProfiles(page, ['Alice', 'Bob']);
    await page.goto('nineball');
    for (const name of ['Alice', 'Bob']) {
      await page.getByPlaceholder('Rechercher ou saisir un nom…').first().click();
      await page
        .getByRole('button', { name: new RegExp(name) })
        .first()
        .click();
    }
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
    await btn(page, '🏆 Bob').click();

    await page.goto('stats');
    await expect(btn(page, /1 Bob 1 victoire/)).toBeVisible();
    await expect(btn(page, /2 Alice 0 victoire/)).toBeVisible();
    await btn(page, /Bob/).click();
    await expect(page.getByText('Parties', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/100\s*%/).first()).toBeVisible();
  });
});

test('statistiques : filtre des dernières 24h', async ({ page }) => {
  await createProfiles(page, ['Alice', 'Bob']);
  await page.evaluate(() => {
    const ids = Object.fromEntries(
      JSON.parse(localStorage.getItem('pool_party_profiles')).map((p) => [p.name, p.id])
    );
    const players = [
      { name: 'Alice', profileId: ids.Alice },
      { name: 'Bob', profileId: ids.Bob }
    ];
    const day = 24 * 60 * 60 * 1000;
    const entry = (id, playedAt, winner) => ({
      id,
      gameId: 'nineball',
      playedAt,
      players,
      winners: [winner],
      scores: {}
    });
    localStorage.setItem(
      'pool_party_history',
      JSON.stringify([entry('old', Date.now() - 3 * day, 'Alice'), entry('new', Date.now(), 'Bob')])
    );
  });
  await page.goto('stats');
  await expect(btn(page, /Alice 1 victoire/)).toBeVisible();
  await btn(page, '24h').first().click();
  await expect(btn(page, /Bob 1 victoire/)).toBeVisible();
  await expect(btn(page, /Alice 1 victoire/)).toHaveCount(0);
});

test('historique : toutes les parties, détail au toucher, filtre par jeu', async ({ page }) => {
  await createProfiles(page, ['Alice', 'Bob']);
  await page.evaluate(() => {
    const ids = Object.fromEntries(
      JSON.parse(localStorage.getItem('pool_party_profiles')).map((p) => [p.name, p.id])
    );
    const t = Date.now();
    localStorage.setItem(
      'pool_party_history',
      JSON.stringify([
        {
          id: 'snk',
          gameId: 'snooker',
          playedAt: t - 60000,
          players: [
            { name: 'Alice', profileId: ids.Alice },
            { name: 'Bob', profileId: ids.Bob }
          ],
          winners: ['Bob'],
          scores: { Alice: 40, Bob: 72 },
          extras: { Alice: { breakMax: 9 }, Bob: { breakMax: 31 } }
        },
        {
          id: 'fb',
          gameId: 'fiveball',
          playedAt: t,
          players: [
            { name: 'Alice', profileId: ids.Alice },
            { name: 'Invité', profileId: null },
            { name: 'Bob', profileId: ids.Bob }
          ],
          winners: ['Invité'],
          places: ['Invité', 'Bob', 'Alice'],
          scores: { Alice: 5, Invité: 20, Bob: 12 }
        }
      ])
    );
  });
  await page.goto('stats');
  await btn(page, 'Historique').click();
  const rows = page.locator('.history-row');
  // la plus récente d'abord, avec son vainqueur
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('5-Ball');
  await expect(rows.first()).toContainText('🏆 Invité');

  // détail : ordre d'arrivée, sans le score du 5-Ball
  await rows.first().click();
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'true');
  const detail = page.locator('.history-detail');
  await expect(detail.locator('.detail-row')).toHaveText([/🥇\s*Invité/, /🥈\s*Bob/, /🥉\s*Alice/]);
  await expect(detail).not.toContainText('20');

  // snooker : scores et meilleurs breaks, vainqueur en tête
  await rows.nth(1).click(); // un seul détail ouvert à la fois
  await expect(detail).toHaveCount(1);
  await expect(detail.locator('.detail-row')).toHaveText([
    /🏆\s*Bob\s*🏅 31\s*72/,
    /Alice\s*🏅 9\s*40/
  ]);

  await page.locator('.pill', { hasText: 'Snooker' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Snooker');

  // la fiche du joueur utilise la même liste
  await btn(page, 'Global').click();
  await btn(page, /Alice/).click();
  await btn(page, 'Historique').click();
  await expect(rows).toHaveCount(2);
  await rows.first().click();
  await expect(page.locator('.history-detail .detail-row')).toHaveCount(3);
});

test('filtres des stats : une ligne de jeux qui glisse, le choix reste visible', async ({
  page
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('stats');
  await btn(page, 'Par jeu').click();
  const games = page.getByRole('group', { name: 'Jeu' });
  // une seule ligne, plus large que l'écran : on la fait glisser
  const { scrollWidth, clientWidth } = await games.evaluate((e) => ({
    scrollWidth: e.scrollWidth,
    clientWidth: e.clientWidth
  }));
  expect(scrollWidth).toBeGreaterThan(clientWidth);
  expect((await games.boundingBox()).height).toBeLessThan(50);
  await games.evaluate((e) => (e.scrollLeft = e.scrollWidth));
  const snooker = games.getByRole('button', { name: 'Snooker' });
  await snooker.click();
  await expect(snooker).toHaveAttribute('aria-pressed', 'true');
  // retour à l'onglet : la ligne redéfile jusqu'au Snooker
  await btn(page, 'Global').click();
  await btn(page, 'Par jeu').click();
  await expect(games.getByRole('button', { name: 'Snooker' })).toBeInViewport({ ratio: 1 });
  // périodes : barre segmentée
  await page.getByRole('group', { name: 'Période' }).getByRole('button', { name: '7j' }).click();
  await expect(
    page.getByRole('group', { name: 'Période' }).getByRole('button', { name: '7j' })
  ).toHaveAttribute('aria-pressed', 'true');
});

test('fiche joueur : onglets Par jeu / Historique, pilules de jeux comme les stats globales', async ({
  page
}) => {
  await createProfiles(page, ['Alice', 'Bob']);
  await page.evaluate(() => {
    const ids = Object.fromEntries(
      JSON.parse(localStorage.getItem('pool_party_profiles')).map((p) => [p.name, p.id])
    );
    const players = [
      { name: 'Alice', profileId: ids.Alice },
      { name: 'Bob', profileId: ids.Bob }
    ];
    const t = Date.now();
    const games = ['chicago', 'snooker', 'straightpool', 'carom', 'killer', 'casin', 'nineball'];
    localStorage.setItem(
      'pool_party_history',
      JSON.stringify(
        games.map((gameId, k) => ({
          id: gameId,
          gameId,
          playedAt: t - k * 60000,
          players,
          winners: [k === 1 ? 'Alice' : 'Bob'],
          scores: { Alice: 40, Bob: 30 },
          extras: { Alice: { breakMax: 12 }, Bob: { breakMax: 5 } }
        }))
      )
    );
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('stats');
  await btn(page, /Alice/).click();

  // Par jeu : une ligne de pilules qui glisse, le premier jeu (ordre de l'accueil) choisi
  const games = page.getByRole('group', { name: 'Jeu' });
  expect((await games.boundingBox()).height).toBeLessThan(50);
  await expect(games.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await games.getByRole('button', { name: 'Snooker' }).click();
  await expect(page.locator('.stat-card').nth(1)).toContainText('1'); // 1 victoire au Snooker

  // Historique : filtres jeu et période, comme dans les stats globales
  await btn(page, 'Historique').click();
  const rows = page.locator('.history-row');
  await expect(rows).toHaveCount(7);
  await page.getByRole('group', { name: 'Jeu' }).getByRole('button', { name: 'Killer' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Période' })).toBeVisible();
});

test.describe('réglages', () => {
  test('thème : appliqué et conservé', async ({ page }) => {
    await page.goto('settings');
    await btn(page, 'Changer de thème').click();
    await page.getByRole('button', { name: /Rouge/ }).first().click();
    const pool = () =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--color-pool').trim()
      );
    await expect.poll(pool).toBe('#6b1219');
    await page.reload();
    await expect.poll(pool).toBe('#6b1219');
  });

  test('langue : passage en anglais', async ({ page }) => {
    await page.goto('settings');
    await btn(page, 'Changer de langue').click();
    await page.getByRole('button', { name: /English/ }).click();
    await expect(
      page.getByRole('navigation').getByRole('button', { name: 'Settings' })
    ).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('pool_party_lang'))).toBe('en');
  });

  test('supprimer les parties des dernières 24h, les plus anciennes restent', async ({ page }) => {
    await page.goto('settings');
    await page.evaluate(() => {
      const day = 24 * 60 * 60 * 1000;
      const entry = (id, playedAt) => ({
        id,
        gameId: 'pool',
        playedAt,
        players: [],
        winners: [],
        scores: {}
      });
      localStorage.setItem(
        'pool_party_history',
        JSON.stringify([entry('old', Date.now() - 2 * day), entry('new', Date.now() - 60000)])
      );
    });
    await page.reload();
    await page.getByRole('button', { name: /Gérer l'historique/ }).click();
    await expect(btn(page, '24h')).toHaveClass(/active/); // choix par défaut
    await btn(page, 'Supprimer').first().click();
    const confirm = page.getByRole('dialog');
    await expect(confirm).toContainText('Supprimer 1 partie des dernières 24 heures ?');
    await confirm.getByRole('button', { name: 'Supprimer' }).click();
    await expect.poll(async () => (await history(page)).map((e) => e.id)).toEqual(['old']);
  });

  test('effacer l’historique d’un jeu, puis tout l’historique', async ({ page }) => {
    await page.goto('settings');
    await page.evaluate(() =>
      localStorage.setItem(
        'pool_party_history',
        JSON.stringify([
          { id: '1', gameId: 'pool', playedAt: Date.now(), players: [], winners: [], scores: {} },
          { id: '2', gameId: 'casin', playedAt: Date.now(), players: [], winners: [], scores: {} }
        ])
      )
    );
    await page.reload();
    // section repliée par défaut : seul le résumé est visible
    const toggle = page.getByRole('button', { name: /Gérer l'historique/ });
    await expect(toggle).toContainText('2 parties enregistrées');
    await expect(btn(page, 'Pool')).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await btn(page, 'Pool').click();
    await btn(page, 'Supprimer').nth(1).click();
    const confirm = page.getByRole('dialog');
    if (await confirm.isVisible())
      await confirm.getByRole('button').filter({ hasNotText: 'Annuler' }).last().click();
    await expect.poll(async () => (await history(page)).map((e) => e.id)).toEqual(['2']);
    await expect(toggle).toContainText('1 partie enregistrée');

    await btn(page, "💥 Effacer tout l'historique").click();
    const confirm2 = page.getByRole('dialog');
    if (await confirm2.isVisible())
      await confirm2.getByRole('button').filter({ hasNotText: 'Annuler' }).last().click();
    await expect.poll(() => history(page)).toEqual([]);
    await expect(toggle).toContainText('Aucune partie enregistrée');
  });
});
