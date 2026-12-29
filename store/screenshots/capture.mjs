// Captures d'écran de la fiche du Play Store, en français et en anglais.
//
// Usage (depuis la racine du dépôt, après `npm run build` dans sveltekit/) :
//   node store/screenshots/capture.mjs            → toutes les captures, fr et en
//   node store/screenshots/capture.mjs 3 fr       → la capture n° 3, en fr seulement
//   node store/screenshots/capture.mjs 2          → les pièces de la vue n° 2 aussi
// Résultat : store/screenshots/raw/<langue>/<n°>-<nom>.png, 1080 × 2160 (2:1),
// et raw/<langue>/parts/ : les pièces des vues à trois téléphones (n° 2 et 8).
//
// Chaque scène est jouée dans sa langue, avec les libellés des fichiers de
// traduction de l'appli. Le hasard (ordre, casse…) est fixé : mêmes écrans à
// chaque fois.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..', '..', 'sveltekit');
const { chromium } = createRequire(join(app, 'package.json'))('@playwright/test');

const PORT = 4190;
const BASE = `http://localhost:${PORT}/pool_party/`;
// Largeur d'un Pixel 7 (412 points), hauteur au rapport 2:1 (le maximum de
// Google Play) : 1080 × 2160 pixels.
const VIEWPORT = { width: 412, height: 824 };
const SCALE = 1080 / 412;
const ALL_TIPS = [
  'fiveball', 'casin', 'snooker', 'killer', 'cutthroat', 'straightpool',
  'carom', 'chicago', 'nineball', 'tenball', 'pool', 'blackball'
];

const i18n = {
  fr: JSON.parse(readFileSync(join(app, 'src/lib/i18n/fr.json'), 'utf8')),
  en: JSON.parse(readFileSync(join(app, 'src/lib/i18n/en.json'), 'utf8'))
};
/** Texte d'une clé de traduction (`match.nextGame`…). */
const tr = (lang, key) => key.split('.').reduce((o, k) => o[k], i18n[lang]);

const btn = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const switchAfter = (page, label) =>
  page.getByText(label).first().locator('xpath=following::*[@role="switch"][1]');
async function addGuests(page, lang, names) {
  for (const name of names) {
    const input = page.getByPlaceholder(tr(lang, 'setup.searchOrType')).first();
    await input.fill(name);
    await input.press('Enter');
  }
}
async function setNumber(page, from, to, nth = 0, step = 1) {
  const b = page.getByRole('button', { name: to > from ? '+' : '−', exact: true }).nth(nth);
  for (let i = 0; i < Math.abs(to - from) / step; i++) await b.click();
}
const next = (page, lang) => btn(page, tr(lang, 'setup.next')).click();
const launch = (page, lang) => btn(page, tr(lang, 'setup.launchGame')).click();
const pot = async (page, lang, ...balls) => {
  for (const b of balls)
    await page
      .getByRole('button', { name: new RegExp(`^${tr(lang, `snooker.balls.${b}`)}\\b`) })
      .click();
};

/** Laisse disparaître les toasts (« À Léa de jouer »…) et les animations. */
const settle = (page) => page.waitForTimeout(3500);

const DAY = 24 * 60 * 60 * 1000;
const PLAYERS = ['Léa', 'Hugo', 'Inès', 'Tom', 'Sarah', 'Malik', 'Zoé', 'Nathan'];

/** Historique fictif de Léa et de ses amis, pour l'écran des statistiques. */
function fakeHistory() {
  const profiles = PLAYERS.map((name, i) => ({ id: `p${i}`, name, createdAt: Date.now() - 90 * DAY }));
  const pick = (k, n) => Array.from({ length: n }, (_, j) => profiles[(k + j) % profiles.length]);
  const games = [
    ['nineball', 12, null], ['pool', 9, null], ['snooker', 6, [34, 52, 18, 27, 41, 23]],
    ['straightpool', 4, [14, 9, 22, 17]], ['killer', 5, null], ['blackball', 3, null]
  ];
  const history = [];
  let t = Date.now() - 60 * DAY;
  let k = 0;
  for (const [gameId, count, breaks] of games) {
    for (let i = 0; i < count; i++, k++) {
      const players = pick(k % 3 === 0 ? 0 : k % 5, gameId === 'killer' ? 4 : 2);
      if (!players.includes(profiles[0])) players[1] = profiles[0];
      const winner = k % 3 === 2 ? players.find((p) => p !== profiles[0]) : profiles[0];
      const scores = breaks ? Object.fromEntries(players.map((p) => [p.name, 40 + ((k * 13) % 50)])) : {};
      const extras = breaks
        ? Object.fromEntries(players.map((p, j) => [p.name, { breakMax: j === 0 ? breaks[i] : breaks[i] - 7 }]))
        : {};
      history.push({
        id: `h${k}`,
        gameId,
        playedAt: (t += DAY * 0.9),
        players: players.map((p) => ({ name: p.name, profileId: p.id })),
        winners: [winner.name],
        places: [winner.name, ...players.filter((p) => p !== winner).map((p) => p.name)],
        scores,
        extras
      });
    }
  }
  return { profiles, history };
}

// ── Les scènes ────────────────────────────────────────────────────────────
// `file` : chemin de la capture sous raw/<langue>/. Les captures de parts/
// sont les pièces des vues à trois téléphones (types de table, thèmes).
const snooker = async (page, lang) => {
  await page.goto(BASE + 'snooker');
  await next(page, lang);
  await addGuests(page, lang, PLAYERS.slice(0, 2));
  await next(page, lang);
  await switchAfter(page, tr(lang, 'match.randomOrder')).click();
  await launch(page, lang);
  // Léa : 16 points ; Hugo en plein break, une rouge empochée : couleur à jouer
  await pot(page, lang, 'red', 'black', 'red', 'black');
  await next(page, lang);
  await pot(page, lang, 'red', 'black', 'red', 'pink', 'red', 'black', 'red');
};
const rules = async (page, lang) => {
  // depuis la carte du jeu, sur l'accueil, descendu jusqu'au schéma du triangle
  await page.goto(BASE);
  const play = tr(lang, 'games.card.play').replace('{name}', 'Pool');
  const card = page.getByRole('link', { name: play, exact: true }).locator('..');
  await card.getByRole('button', { name: tr(lang, 'games.card.rules') }).click();
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const body = document.querySelector('[role=dialog] .popup-body');
    const img = body.querySelector('img');
    const gap = img.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
    body.scrollTop += gap + 16;
  });
  await page.waitForTimeout(400);
};

const SCENES = [
  {
    file: '1-accueil.png',
    storage: { pool_party_favorites: ['fiveball', 'snooker'] },
    async run(page) {
      await page.goto(BASE);
      await page.waitForTimeout(800);
    }
  },
  // 2 · un jeu par type de table : Cutthroat, Casin, Snooker
  {
    file: 'parts/2-cutthroat.png',
    async run(page, lang) {
      await page.goto(BASE + 'cutthroat');
      await next(page, lang);
      await addGuests(page, lang, PLAYERS.slice(0, 3));
      await next(page, lang);
      await launch(page, lang);
      for (const n of [1, 2, 6, 7, 12])
        await btn(page, tr(lang, 'common.ballN').replace('{n}', String(n))).click();
    }
  },
  {
    file: 'parts/2-casin.png',
    async run(page, lang) {
      await page.goto(BASE + 'casin');
      await next(page, lang);
      await addGuests(page, lang, PLAYERS.slice(0, 2));
      await next(page, lang);
      await switchAfter(page, tr(lang, 'match.randomOrder')).click();
      await launch(page, lang);
      const act = (k) =>
        page.getByRole('button', { name: new RegExp(`${tr(lang, `casin.actions.${k}`)}$`) }).click();
      for (const step of ['direct', 'rouge', 'next', 'bande1', 'next', 'direct', 'bande2', 'next']) {
        if (step === 'next') await next(page, lang);
        else await act(step);
      }
    }
  },
  { file: 'parts/2-snooker.png', run: snooker },
  {
    file: '3-killer-8-joueurs.png',
    async run(page, lang) {
      await page.goto(BASE + 'killer');
      await setNumber(page, 4, 8);
      await next(page, lang);
      await addGuests(page, lang, PLAYERS);
      await next(page, lang);
      await launch(page, lang);
      // quelques tours : des vies perdues, des jokers utilisés
      const ok = () => btn(page, tr(lang, 'killer.actionHit')).click();
      const miss = () => btn(page, tr(lang, 'killer.actionMiss')).click();
      const joker = async (k) => {
        await btn(page, tr(lang, 'killer.actionJoker')).click();
        await page.getByRole('button', { name: new RegExp(tr(lang, `killer.jokers.${k}`)) }).click();
      };
      for (const a of [ok, miss, ok, miss, ok, ok, miss, ok]) await a();
      await joker('pass');
      await miss();
      await joker('hand');
      await ok();
      for (const a of [miss, ok, ok, miss, ok, miss, miss, ok]) await a();
      await joker('pass');
      await ok();
    }
  },
  {
    file: '4-9ball-equipes.png',
    async run(page, lang) {
      await page.goto(BASE + 'nineball');
      await setNumber(page, 2, 4);
      await addGuests(page, lang, PLAYERS.slice(0, 4));
      await switchAfter(page, tr(lang, 'setup.teamMode')).click();
      await launch(page, lang);
    }
  },
  { file: '5-regles-pool.png', run: rules },
  {
    file: '6-match-bo5.png',
    async run(page, lang) {
      // Match de 14-1 en BO 5, 3 joueurs, cible 20 : des breaks variés
      await page.goto(BASE + 'straightpool');
      await setNumber(page, 2, 3);
      await setNumber(page, 50, 20, 1, 10);
      await next(page, lang);
      await addGuests(page, lang, PLAYERS.slice(0, 3));
      await next(page, lang);
      await switchAfter(page, tr(lang, 'match.randomOrder')).click();
      await switchAfter(page, tr(lang, 'match.matchMode')).click();
      // BO 5 (3 par défaut, de 2 en 2) : le sélecteur du mode match
      await page
        .locator('.match-setup-section')
        .getByRole('button', { name: '+', exact: true })
        .click();
      await btn(page, tr(lang, 'setup.launchMatch')).click();
      // Les breaks de chaque tour ; au dernier, le joueur dont c'est le tour
      // empoche jusqu'à la victoire.
      const GAMES = [
        [7, 3, 5],
        [4, 9, 2, 6],
        [12, 5, 15],
        [2, 6, 8, 3, 4],
        [9, 1, 4]
      ];
      const dialog = page.getByRole('dialog');
      for (const [g, turns] of GAMES.entries()) {
        for (const n of turns) {
          for (let j = 0; j < n; j++) await btn(page, '+').click();
          await next(page, lang);
        }
        while (!(await dialog.count())) await btn(page, '+').click();
        await page.waitForTimeout(400);
        const go = btn(page, tr(lang, 'match.nextGame'));
        const fun = btn(page, tr(lang, 'match.continueForFun'));
        if (g < GAMES.length - 1) await ((await go.count()) ? go : fun).click();
        await page.waitForTimeout(400);
      }
      const final = btn(page, tr(lang, 'match.viewFinal'));
      if (await final.count()) await final.click();
      else await btn(page, tr(lang, 'match.endMatch')).click();
    }
  },
  {
    file: '7-stats-joueur.png',
    async run(page) {
      const { profiles, history } = fakeHistory();
      await page.goto(BASE);
      await page.evaluate(
        ({ profiles, history }) => {
          localStorage.setItem('pool_party_profiles', JSON.stringify(profiles));
          localStorage.setItem('pool_party_history', JSON.stringify(history));
          // Léa a atteint le niveau 9 du RDS
          localStorage.setItem(
            'pool_party_rds_progress',
            JSON.stringify({ p0: { lastLevel: 8, maxLevel: 9 } })
          );
        },
        { profiles, history }
      );
      await page.goto(BASE + 'stats/p0');
      await page.getByRole('button', { name: 'Snooker', exact: true }).click();
      await page.waitForTimeout(800);
    }
  },
  // 8 · la même vue (le Snooker) dans d'autres thèmes
  ...['blue', 'red'].map((theme) => ({ file: `parts/8-snooker-${theme}.png`, theme, run: snooker }))
];

// ── Lancement ─────────────────────────────────────────────────────────────
const [onlyN, onlyLang] = process.argv.slice(2);
const langs = onlyLang ? [onlyLang] : ['fr', 'en'];
const jobs = SCENES.filter(
  (sc) => !onlyN || sc.file.startsWith(onlyN) || sc.file.includes(`/${onlyN}`)
);

const server = spawn(process.execPath, ['e2e/ghpages-server.js', String(PORT)], {
  cwd: app,
  stdio: 'ignore'
});
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}
);
try {
  for (const scene of jobs) {
    for (const lang of langs) {
      const ctx = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: SCALE,
        serviceWorkers: 'block',
        locale: lang === 'fr' ? 'fr-FR' : 'en-GB'
      });
      await ctx.addInitScript(
        ([l, tips, th, extra]) => {
          localStorage.setItem('pool_party_lang', l);
          localStorage.setItem('pool_party_theme', th);
          for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, JSON.stringify(v));
          localStorage.setItem('pool_party_tips_hidden', JSON.stringify(tips));
          let a = 0x9e3779b9; // hasard fixé (mulberry32), comme dans les tests e2e
          Math.random = () => {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
          };
        },
        [lang, ALL_TIPS, scene.theme ?? 'green', scene.storage ?? {}]
      );
      const page = await ctx.newPage();
      await scene.run(page, lang);
      await page.mouse.move(0, 0);
      await settle(page);
      const file = join(here, 'raw', lang, scene.file);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
      console.log(`✓ ${lang} ${scene.file}`);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.kill();
}
