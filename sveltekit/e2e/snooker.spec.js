import {
  test,
  expect,
  history,
  btn,
  switchAfter,
  undoBtn,
  re,
  TEAM_A,
  TEAM_B
} from './fixtures.js';

const ball = (page, label) => page.getByRole('button', { name: new RegExp(`^${label}\\b`) });
const pot = async (page, ...labels) => {
  for (const l of labels) await ball(page, l).click();
};
const banner = (page) => page.locator('.snk-active-info');

async function start(page, { mode = 'simple', short = true } = {}) {
  await page.goto('snooker');
  if (mode === 'expert') await btn(page, '🔴 Expert').click();
  await btn(page, 'Suivant →').click();
  await btn(page, 'Suivant →').click(); // noms par défaut : Joueur 1 / Joueur 2
  if (short) await switchAfter(page, 'Mode rapide').click();
  await switchAfter(page, 'Ordre aléatoire').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(banner(page)).toContainText('Tour de Joueur 1');
}

async function fault(page, { value = null, reds = 0 } = {}) {
  await btn(page, '⚠️ Faute').click();
  const d = page.getByRole('dialog');
  if (reds) {
    await switchAfter(page, 'Rouges empochées pendant la faute').click();
    for (let i = 1; i < reds; i++)
      await d.getByRole('button', { name: '+', exact: true }).nth(1).click();
  }
  if (value)
    for (let i = 4; i < value; i++)
      await d.getByRole('button', { name: '+', exact: true }).first().click();
  await d.getByRole('button', { name: 'Valider' }).click();
}

/**
 * Amène une frame courte (6 rouges) à égalité 36-36 :
 * J1 = 3 × (rouge + noire) = 24 ; J2 = 3 × (rouge + rose) + jaune = 23 ;
 * J1 : verte, marron, bleue = 36 ; J2 : rose, noire = 36.
 */
async function playToTie(page) {
  await pot(page, 'Rouge', 'Noire', 'Rouge', 'Noire', 'Rouge', 'Noire');
  await btn(page, 'Suivant →').click();
  await pot(page, 'Rouge', 'Rose', 'Rouge', 'Rose', 'Rouge', 'Rose');
  await expect(banner(page)).toContainText('Phase finale');
  await pot(page, 'Jaune');
  await btn(page, 'Suivant →').click();
  await pot(page, 'Verte', 'Marron', 'Bleue');
  await btn(page, 'Suivant →').click();
  await pot(page, 'Rose', 'Noire');
}

test.describe('snooker', () => {
  test('mode simple : break, coup multiple, faute avec rouges tombées, frame complète', async ({
    page
  }) => {
    await start(page);
    await expect(banner(page)).toContainText('Rouges restantes : 6');
    await pot(page, 'Rouge', 'Noire');
    await expect(banner(page)).toContainText('Break : 8');

    await btn(page, '🔴🔴 Coup multiple').click();
    const d = page.getByRole('dialog');
    // 2 rouges au départ, pas de couleurs à cocher (ce serait une faute)
    await expect(d.getByRole('button', { name: /^Bleue/ })).toHaveCount(0);
    // juste la question et le nombre : ni libellé répété, ni points
    await expect(d).not.toContainText('pts');
    await expect(d.locator('.snk-multi-red-value')).toHaveText('2');
    await d.getByRole('button', { name: '+', exact: true }).click();
    await expect(d.locator('.snk-multi-red-value')).toHaveText('3');
    await d.getByRole('button', { name: '−', exact: true }).click();
    await expect(d.locator('.snk-multi-red-value')).toHaveText('2');
    await d.getByRole('button', { name: 'Valider' }).click();
    await expect(banner(page)).toContainText('Rouges restantes : 3');
    await expect(banner(page)).toContainText('Break : 10');

    // faute en phase couleur avec 1 rouge tombée : 5 pts à l'adversaire
    await fault(page, { value: 5, reds: 1 });
    await expect(banner(page)).toContainText('Tour de Joueur 2');
    await expect(banner(page)).toContainText('Rouges restantes : 2');

    await pot(page, 'Rouge', 'Noire', 'Rouge', 'Noire');
    // phase finale : la couleur à jouer, sans les rouges ni la valeur
    await expect(banner(page)).toContainText('Phase finale — jouer : Jaune');
    await expect(banner(page)).not.toContainText('Rouges restantes');
    await expect(banner(page)).not.toContainText('(2 pts)');
    await expect(banner(page)).toContainText('Max restant');
    await pot(page, 'Jaune', 'Verte', 'Marron', 'Bleue', 'Rose', 'Noire');
    const win = page.getByRole('dialog');
    await expect(win).toContainText('Joueur 2');
    // classement final : trophée pour le vainqueur, pastille de couleur pour les autres
    await expect(win.locator('.snk-ranking-row').first()).toContainText('🏆');
    await expect(win.locator('.snk-ranking-row').nth(1)).toContainText('🟡');
    const [e] = await history(page);
    expect(e).toMatchObject({
      gameId: 'snooker',
      winners: ['Joueur 2'],
      scores: { 'Joueur 1': 10, 'Joueur 2': 5 + 16 + 27 },
      extras: { 'Joueur 1': { breakMax: 10 }, 'Joueur 2': { breakMax: 43 } }
    });
  });

  test('phase finale : seule la couleur suivante est jouable', async ({ page }) => {
    await start(page);
    for (let i = 0; i < 6; i++) await pot(page, 'Rouge', 'Noire');
    await expect(ball(page, 'Jaune')).toBeEnabled();
    await expect(ball(page, 'Verte')).toBeDisabled();
    await expect(banner(page)).toContainText('Max restant sur la table : 27 pts');
  });

  test('mode expert : rejouer depuis la position d’origine ou la nouvelle position', async ({
    page
  }) => {
    await start(page, { mode: 'expert' });
    await pot(page, 'Rouge');
    await fault(page);
    const choice = page.getByRole('dialog');
    await expect(choice.getByRole('button', { name: /Prendre les points/ })).toBeVisible();
    await choice.getByRole('button', { name: /position d'origine/ }).click();
    await expect(banner(page)).toContainText('Rejoue (suite à une faute)');
    await expect(banner(page)).toContainText('Jouer une couleur');
    await expect(banner(page)).toContainText('Tour de Joueur 1');

    await undoBtn(page).click();
    await fault(page);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /nouvelle position/ })
      .click();
    await expect(banner(page)).toContainText('Jouer une rouge');
    await expect(banner(page)).toContainText('Tour de Joueur 1');

    await undoBtn(page).click();
    await fault(page);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Prendre les points/ })
      .click();
    // en phase couleur, pas de free ball proposée
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(banner(page)).toContainText('Tour de Joueur 2');
  });

  test('mode expert : free ball après une faute en phase rouge', async ({ page }) => {
    await start(page, { mode: 'expert' });
    await fault(page);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Prendre les points/ })
      .click();
    await page.getByRole('button', { name: '✅ Utiliser la free ball' }).click();
    await btn(page, '🎱 Free Ball').click();
    await expect(banner(page)).toContainText('Break : 1');
    await expect(banner(page)).toContainText('Jouer une couleur');
  });

  test('égalité : remettre la noire, faute sur la noire = défaite', async ({ page }) => {
    await start(page, { mode: 'expert' });
    await playToTie(page);
    const tie = page.getByRole('dialog');
    await expect(tie).toContainText('Égalité');
    await expect(tie).toContainText('Joueur 1 & Joueur 2 sont à égalité (36 pts).');
    await tie.getByRole('button', { name: /Remettre la noire/ }).click();
    await expect(banner(page)).toContainText('Noire remise en jeu : Joueur 1 & Joueur 2');
    await expect(banner(page)).toContainText('Max restant sur la table : 7 pts');

    const starter = (await banner(page).innerText()).includes('Tour de Joueur 1')
      ? 'Joueur 1'
      : 'Joueur 2';
    const other = starter === 'Joueur 1' ? 'Joueur 2' : 'Joueur 1';
    await btn(page, '⚠️ Faute').click();
    await expect(page.getByRole('dialog')).toContainText('min 7');
    await page.getByRole('dialog').getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByRole('dialog')).toContainText(other);
    const [e] = await history(page);
    expect(e.winners).toEqual([other]);
    expect(e.scores).toEqual({ [starter]: 36, [other]: 43 });
  });

  test('égalité : match nul, ou annuler le dernier coup', async ({ page }) => {
    await start(page);
    await playToTie(page);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: '↩ Annuler le dernier coup' })
      .click();
    await expect(ball(page, 'Noire')).toBeEnabled();
    expect(await history(page)).toEqual([]);

    await pot(page, 'Noire');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /match nul/ })
      .click();
    const end = page.getByRole('dialog');
    await expect(end).toContainText('Égalité !');
    await expect(end).toContainText('36 points chacun');
    const [e] = await history(page);
    expect(e.winners.sort()).toEqual(['Joueur 1', 'Joueur 2']);
  });
});

test.describe('snooker en équipes', () => {
  /** 4 joueurs par défaut, en équipes : A = Joueur 1 & 3, B = Joueur 2 & 4. */
  async function startTeams(page, { match = false } = {}) {
    await page.goto('snooker');
    await btn(page, '+').first().click();
    await btn(page, '+').first().click();
    await page.getByRole('switch', { name: '👥 Mode équipe' }).click();
    await btn(page, 'Suivant →').click();
    await btn(page, 'Suivant →').click();
    await expect(page.getByText(re(TEAM_A, ' : Joueur 1 & Joueur 3'))).toBeVisible();
    await switchAfter(page, 'Mode rapide').click();
    if (!match) await switchAfter(page, 'Ordre aléatoire').click();
    if (match) await switchAfter(page, 'Mode match').click();
    await btn(page, match ? '🏆 Lancer le match !' : '🎱 Lancer la partie !').click();
    await expect(banner(page)).toContainText(
      re('Tour de Joueur \\d · (', TEAM_A, '|', TEAM_B, ')')
    );
  }
  /** Carte de l'équipe A (bleue) ou B (rouge). */
  const card = (page, team) => page.locator(`.snk-team-card.team-${team}`);
  /** Le joueur actif empoche tout ce qui reste (rouge + noire, puis les couleurs). */
  async function clear(page) {
    while (await ball(page, 'Rouge').count()) await pot(page, 'Rouge', 'Noire');
    await pot(page, 'Jaune', 'Verte', 'Marron', 'Bleue', 'Rose', 'Noire');
  }

  test('rotation A1, B1, A2, B2, faute à l’équipe adverse, frame gagnée', async ({ page }) => {
    await startTeams(page);
    const turns = [];
    for (let k = 0; k < 4; k++) {
      turns.push((await banner(page).locator('.snk-active-name').innerText()).trim());
      await btn(page, 'Suivant →').click();
    }
    const a = await card(page, 'a').locator('.snk-team-label').innerText();
    const b = await card(page, 'b').locator('.snk-team-label').innerText();
    expect(turns.map((x) => x.toUpperCase())).toEqual(
      [`Joueur 1 · ${a}`, `Joueur 2 · ${b}`, `Joueur 3 · ${a}`, `Joueur 4 · ${b}`].map((x) =>
        `Tour de ${x}`.toUpperCase()
      )
    );

    await pot(page, 'Rouge', 'Noire');
    await fault(page); // Joueur 1 : 4 points pour l'équipe B
    await expect(card(page, 'b')).toContainText('Fautes adverses : +4');
    await expect(card(page, 'b').locator('.snk-card-score')).toHaveText('4');
    await expect(card(page, 'a').locator('.snk-card-score')).toHaveText('8');
    await expect(card(page, 'b').locator('[aria-current="true"]')).toContainText('Joueur 2');

    await clear(page); // Joueur 2 : 4 + 67 (5 rouges restantes)
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(re(TEAM_B));
    await expect(dialog).toContainText('Joueur 2 & Joueur 4');
    const [entry] = await history(page);
    expect(entry.teams).toEqual([
      ['Joueur 1', 'Joueur 3'],
      ['Joueur 2', 'Joueur 4']
    ]);
    expect(entry.winners).toEqual(['Joueur 2', 'Joueur 4']);
  });

  test('match en équipes : la question d’ordre, et la reprise après rechargement', async ({
    page
  }) => {
    await startTeams(page, { match: true });
    await clear(page);
    await expect(page.getByText('Partie 1/3 terminée')).toBeVisible();
    await btn(page, 'Partie suivante →').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('🔀 Ordre de jeu');
    await expect(dialog).toContainText(re('(', TEAM_A, '|', TEAM_B, ') casse'));
    await btn(page, /Garder l.ordre/).click();
    await expect(page.locator('.snk-team-card')).toHaveCount(2);

    await pot(page, 'Rouge', 'Noire');
    await page.reload();
    await expect(page.getByText('▶ Partie reprise')).toBeVisible();
    await expect(page.locator('.snk-team-card')).toHaveCount(2);
    await expect(banner(page)).toContainText('Break : 8');
  });
});
