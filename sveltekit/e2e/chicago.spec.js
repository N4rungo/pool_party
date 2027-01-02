import {
  test,
  expect,
  history,
  btn,
  addGuests,
  undoBtn,
  switchAfter,
  setNumber,
  expectNoHorizontalOverflow,
  re,
  TEAM_A,
  TEAM_B
} from './fixtures.js';

const ball = (page, n) => btn(page, `Bille ${n}`);

/** Lance une partie Alice / Bob et renvoie [premier joueur, second]. */
async function start(page, { lost = false } = {}) {
  await page.goto('chicago');
  await addGuests(page, ['Alice', 'Bob']);
  if (lost) await btn(page, '❌ Perdue').click();
  await btn(page, '🎱 Lancer la partie !').click();
  const toast = page.getByText(/commence\s!/);
  await expect(toast).toBeVisible();
  const first = (await toast.innerText()).includes('Alice') ? 'Alice' : 'Bob';
  return [first, first === 'Alice' ? 'Bob' : 'Alice'];
}

const pocket = async (page, ...balls) => {
  for (const n of balls) await ball(page, n).click();
};

test('victoire à 61 points', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 15, 14, 13, 12);
  await expect(page.getByText(`${first} 54 / 61`)).toBeVisible();
  await pocket(page, 7);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(first);
  const [e] = await history(page);
  expect(e).toMatchObject({
    gameId: 'chicago',
    winners: [first],
    scores: { [first]: 61, [second]: 0 }
  });

  // annuler le coup décisif retire la partie de l'historique
  await btn(page, '↩ Annuler le dernier coup').click();
  await expect(dialog).toBeHidden();
  expect(await history(page)).toEqual([]);
  await pocket(page, 8);
  expect((await history(page)).map((x) => x.scores[first])).toEqual([62]);
});

test('passer la main, annuler', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 9);
  await expect(ball(page, 9)).toBeDisabled();
  await btn(page, 'Suivant →').click();
  await pocket(page, 4);
  await expect(page.getByText(`${second} 4 / 61`)).toBeVisible();
  await undoBtn(page).click();
  await expect(page.getByText(`${second} 0 / 61`)).toBeVisible();
  await expect(ball(page, 4)).toBeEnabled();
  await undoBtn(page).click(); // annule le « Suivant »
  await undoBtn(page).click(); // annule la 9
  await expect(page.getByText(`${first} 0 / 61`)).toBeVisible();
  await expect(undoBtn(page)).toBeDisabled();
});

test('break en cours et meilleur break, jusque dans l’historique', async ({ page }) => {
  const [first, second] = await start(page);
  const now = page.getByText(/^Break en cours\s:/);
  await expect(now).toHaveText(/:\s0$/);
  await pocket(page, 3, 6);
  await expect(now).toHaveText(/:\s9$/);
  await btn(page, 'Suivant →').click();
  await expect(now).toHaveText(/:\s0$/);
  await pocket(page, 2);
  await btn(page, 'Suivant →').click();
  await pocket(page, 15, 14, 13, 10); // first : 9 + 52 = 61, break de 52
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/Meilleur break\s:\s52/);
  const [e] = await history(page);
  expect(e.extras).toEqual({ [first]: { breakMax: 52 }, [second]: { breakMax: 2 } });
});

test('toutes les billes sans 61 : égalité', async ({ page }) => {
  const [first, second] = await start(page);
  await pocket(page, 15, 14, 13, 11, 7); // 60
  await btn(page, 'Suivant →').click();
  await pocket(page, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12); // 60
  await expect(page.getByRole('dialog')).toContainText('Égalité !');
  const [e] = await history(page);
  expect(e.winners.sort()).toEqual([first, second].sort());
  expect(e.scores).toEqual({ [first]: 60, [second]: 60 });
});

// Mode match : la casse de la partie suivante suit l'option « Ordre de casse ».
// Le premier joueur gagne la partie 1 : en alternance l'autre casse, sinon lui.
for (const [chip, sameStarter] of [
  ['🔄 Alternée', false],
  ['🏆 Vainqueur', true]
]) {
  test(`match, casse « ${chip} » : qui commence la partie 2`, async ({ page }) => {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await switchAfter(page, 'Mode match').click();
    await btn(page, chip).click();
    await btn(page, '🏆 Lancer le match !').click();
    const starts = page.getByText(/commence\s!/).last();
    await expect(starts).toBeVisible();
    const first = (await starts.innerText()).includes('Alice') ? 'Alice' : 'Bob';
    const second = first === 'Alice' ? 'Bob' : 'Alice';

    await pocket(page, 15, 14, 13, 12, 7);
    await btn(page, 'Partie suivante →').click();
    await expect(
      page.getByText(`${sameStarter ? first : second} commence\u202f!`).last()
    ).toBeVisible();
  });
}

// « Infos match » : le compteur de chaque joueur vise la majorité des manches.
for (const [bo, target] of [
  [3, 2],
  [5, 3],
  [7, 4]
]) {
  test(`infos match en BO${bo} : objectif ${target} victoires`, async ({ page }) => {
    await page.goto('chicago');
    await addGuests(page, ['Alice', 'Bob']);
    await switchAfter(page, 'Mode match').click();
    const plus = page.locator('.stepper-btn').last();
    for (let n = 3; n < bo; n += 2) await plus.click();
    await expect(page.getByText(`${bo} parties`)).toBeVisible();
    await btn(page, '🏆 Lancer le match !').click();
    await page.getByRole('button', { name: 'Infos match' }).click();
    await expect(page.getByText(`0 / ${target}`)).toHaveCount(2);
  });
}

test('faute : pas de bouton en « remise en jeu » (par défaut)', async ({ page }) => {
  await page.goto('chicago');
  await expect(btn(page, '🔁 Remise en jeu')).toHaveClass(/active/);
  await addGuests(page, ['Alice', 'Bob']);
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(btn(page, 'Suivant →')).toBeVisible();
  await expect(btn(page, '⚠️ Faute')).toHaveCount(0);
});

test('faute en variante « perdue » : billes choisies barrées, sans points, annulable', async ({
  page
}) => {
  const [first, second] = await start(page, { lost: true });
  await pocket(page, 9);
  await btn(page, '⚠️ Faute').click();
  const d = page.getByRole('dialog');
  // seules les billes encore sur la table se sélectionnent
  await expect(d.getByRole('button', { name: 'Bille 9', exact: true })).toHaveCount(0);
  await expect(btn(page, 'Aucune bille tombée : passer la main')).toBeVisible();
  await d.getByRole('button', { name: 'Bille 4', exact: true }).click();
  await d.getByRole('button', { name: 'Bille 12', exact: true }).click();
  await d.getByRole('button', { name: 'Bille 12', exact: true }).click(); // désélectionne
  await d.getByRole('button', { name: 'Bille 15', exact: true }).click();
  await btn(page, 'Perdre 2 billes et passer la main').click();
  await expect(d).toBeHidden();

  // barrées, désactivées, sans points ; la main est passée
  await expect(btn(page, 'Bille 4 (perdue)')).toBeDisabled();
  await expect(btn(page, 'Bille 15 (perdue)')).toBeDisabled();
  await expect(ball(page, 12)).toBeEnabled();
  await expect(page.getByText(`${first} 9 / 61`)).toBeVisible();
  await pocket(page, 5);
  await expect(page.getByText(`${second} 5 / 61`)).toBeVisible();

  // annuler la bille 5, puis la faute : les billes reviennent
  await undoBtn(page).click();
  await undoBtn(page).click();
  await expect(ball(page, 4)).toBeEnabled();
  await expect(ball(page, 15)).toBeEnabled();
  await expect(page.locator('.chicago-ball.lost')).toHaveCount(0);
});

// ── 3 ou 4 joueurs ──────────────────────────────────────────────────────────

/** Lance une partie à 3 joueurs, dans l'ordre saisi (Alice, Bob, Chloé). */
async function startThree(page, { match = false } = {}) {
  await page.goto('chicago');
  await setNumber(page, 2, 3);
  await addGuests(page, ['Alice', 'Bob', 'Chloé']);
  await expect(page.getByText('🎯 Objectif : 41 points')).toBeVisible();
  if (match) {
    await switchAfter(page, 'Mode match').click();
    await btn(page, '🏆 Lancer le match !').click();
  } else {
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
  }
}

test('3 joueurs : objectif 41, 2e place jouée, classement dans l’historique', async ({ page }) => {
  await startThree(page);
  await expect(page.getByText('Alice 0 / 41')).toBeVisible();
  await pocket(page, 15, 14, 11, 1); // Alice : 41
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Alice');
  await btn(page, '▶ Continuer pour la 2e place').click();

  // Alice ne joue plus : la main est à Bob, puis Chloé, puis Bob
  await pocket(page, 13, 12, 10, 6); // Bob : 41
  await expect(dialog).toContainText('Bob');
  await expect(dialog).toContainText('termine 2e');
  const [e] = await history(page);
  expect(e).toMatchObject({
    winners: ['Alice'],
    places: ['Alice', 'Bob', 'Chloé'],
    scores: { Alice: 41, Bob: 41, Chloé: 0 }
  });
});

test('4 joueurs : cartes en grille, objectif 31, pas de débordement', async ({ page }) => {
  await page.goto('chicago');
  await setNumber(page, 2, 4);
  await addGuests(page, ['Alice', 'Bob', 'Chloé', 'Dan']);
  await expect(page.getByText('🎯 Objectif : 31 points')).toBeVisible();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.locator('.chicago-scores.grid .chicago-score-card')).toHaveCount(4);
  await expect(page.getByText('/ 31')).toHaveCount(4);
  await expectNoHorizontalOverflow(page);
});

test('match à 3 : avant la partie suivante, garder ou retirer l’ordre', async ({ page }) => {
  await startThree(page, { match: true });
  const starts = page.getByText(/commence\s!/).last();
  await expect(starts).toBeVisible();
  const first = (await starts.innerText()).match(/🎯 (\S+) commence/)[1];
  await pocket(page, 15, 14, 11, 1); // le premier atteint 41
  await btn(page, 'Partie suivante →').click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('🔀 Ordre de jeu');
  await expect(dialog).not.toContainText(`${first} casse`); // la casse tourne
  await page.getByLabel('Ne plus demander pour ce match').check();
  await btn(page, /Garder l.ordre/).click();
  await expect(page.getByText(/commence\s!/).last()).toBeVisible();

  // choix retenu : la partie 3 démarre sans poser la question
  await pocket(page, 15, 14, 11, 1);
  await btn(page, 'Partie suivante →').click();
  await expect(page.getByText('🔀 Ordre de jeu')).toHaveCount(0);
  await expect(page.locator('.chicago-scores')).toBeVisible();
});

// ── Équipes ─────────────────────────────────────────────────────────────────

/** 4 joueurs en équipes : Alice & Chloé (A) contre Bob & Dan (B). */
async function startTeams(page, { match = false, random = false } = {}) {
  await page.goto('chicago');
  await setNumber(page, 2, 4);
  await addGuests(page, ['Alice', 'Bob', 'Chloé', 'Dan']);
  await switchAfter(page, 'Mode équipe').click();
  await expect(page.getByText('🎯 Objectif : 61 points par équipe')).toBeVisible();
  if (!random) await switchAfter(page, 'Ordre aléatoire').click();
  if (match) {
    await switchAfter(page, 'Mode match').click();
    await btn(page, '🏆 Lancer le match !').click();
  } else {
    await btn(page, '🎱 Lancer la partie !').click();
  }
}

test('équipes : rotation A1 B1 A2 B2, points additionnés, victoire à 61', async ({ page }) => {
  await startTeams(page);
  const cards = page.locator('.chicago-score-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText(re(TEAM_A));
  await expect(page.locator('.chicago-member.now')).toContainText('Alice');
  await pocket(page, 15, 14, 13); // Alice : 42
  await btn(page, 'Suivant →').click();
  await expect(page.locator('.chicago-member.now')).toContainText('Bob');
  await btn(page, 'Suivant →').click();
  await expect(page.locator('.chicago-member.now')).toContainText('Chloé');
  await pocket(page, 12, 11); // A : 65
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(re(TEAM_A));
  await expect(dialog).toContainText('Alice & Chloé • 65 points');
  await expectNoHorizontalOverflow(page);

  const [e] = await history(page);
  expect(e).toMatchObject({
    winners: ['Alice', 'Chloé'],
    teams: [
      ['Alice', 'Chloé'],
      ['Bob', 'Dan']
    ],
    scores: { Alice: 42, Chloé: 23, Bob: 0, Dan: 0 },
    extras: { Alice: { breakMax: 42 }, Chloé: { breakMax: 23 } }
  });
});

test('équipes à 3 : le joueur seul donne son nom à son équipe', async ({ page }) => {
  await page.goto('chicago');
  await setNumber(page, 2, 3);
  await addGuests(page, ['Alice', 'Bob', 'Chloé']);
  await switchAfter(page, 'Mode équipe').click();
  await btn(page, '🎱 Lancer la partie !').click();
  await expect(page.locator('.chicago-team-label')).toHaveText([re('^', TEAM_A, '$'), 'Bob']);
});

test('match en équipes : la question porte sur l’ordre dans chaque équipe', async ({ page }) => {
  await startTeams(page, { match: true, random: true });
  await pocket(page, 15, 14, 13, 12, 11); // l'équipe qui casse gagne
  await btn(page, 'Partie suivante →').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('🔀 Ordre de jeu');
  await expect(dialog).toContainText(
    re('(', TEAM_A, '|', TEAM_B, ') casse. Et l.ordre dans chaque équipe')
  );
  await btn(page, '🔀 Nouvel ordre').click();
  await expect(page.locator('.chicago-score-card')).toHaveCount(2);
});

// Le triangle passe en priorité : sur un écran moins haut, les cartes se
// resserrent puis défilent, et le joueur en cours reste visible.
for (const teams of [false, true]) {
  test(`écran bas${teams ? ', en équipes' : ''} : triangle entier, joueur en cours visible`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 412, height: 740 });
    await page.goto('chicago');
    await setNumber(page, 2, 4);
    await addGuests(page, ['Alice', 'Bob', 'Chloé', 'Dan']);
    if (teams) await switchAfter(page, 'Mode équipe').click();
    await switchAfter(page, 'Ordre aléatoire').click();
    await btn(page, '🎱 Lancer la partie !').click();
    const footer = page.locator('.game-layout-footer');
    for (const name of ['Alice', 'Bob', 'Chloé', 'Dan']) {
      const current = page.locator('[aria-current="true"]');
      await expect(current).toContainText(name);
      await expect(current).toBeInViewport({ ratio: 1 });
      // dernière rangée du triangle au-dessus du bouton « Suivant »
      const ball = await btn(page, 'Bille 11').boundingBox();
      const foot = await footer.boundingBox();
      expect(ball.y + ball.height).toBeLessThanOrEqual(foot.y);
      await btn(page, 'Suivant →').click();
    }
  });
}

// Triangle adaptatif : espacement normal sur un grand écran, resserré avant
// de rogner les cartes quand la hauteur manque.
for (const [height, spaced] of [
  [915, true],
  [800, false]
]) {
  test(`triangle en ${height} px de haut : ${spaced ? 'espacement normal' : 'resserré, cartes entières'}`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 412, height });
    await page.goto('chicago');
    await setNumber(page, 2, 4);
    await addGuests(page, ['Alice', 'Bob', 'Chloé', 'Dan']);
    await btn(page, '🎱 Lancer la partie !').click();
    const ball = await btn(page, 'Bille 1').boundingBox();
    if (spaced) expect(ball.height).toBe(56);
    else expect(ball.height).toBeLessThan(56);
    expect(ball.height).toBeGreaterThanOrEqual(38);
    // aucune carte rognée : toutes entièrement visibles
    for (const card of await page.locator('.chicago-score-card').all()) {
      await expect(card).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('.fit-zone.clipped')).toHaveCount(0);
  });
}
