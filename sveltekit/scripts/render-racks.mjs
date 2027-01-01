// Génère les images de mise en place du triangle affichées dans les règles
// (static/assets/rack_<jeu>.png), dans le style du RDS : les vraies images
// de billes de l'appli, grises quand la bille est libre.
//
//   node scripts/render-racks.mjs
//
// Utilise Chromium via Playwright (PW_CHROMIUM_PATH si le navigateur n'est
// pas celui de Playwright).
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'assets');

// Centres des 15 emplacements (en % de 300 × 268), sommet en premier :
// mêmes positions que le triangle15 de RackLayout.
const POSITIONS = [
  [50, 11.2],
  [40, 30.6],
  [60, 30.6],
  [30, 50],
  [50, 50],
  [70, 50],
  [20, 69.4],
  [40, 69.4],
  [60, 69.4],
  [80, 69.4],
  [10, 88.8],
  [30, 88.8],
  [50, 88.8],
  [70, 88.8],
  [90, 88.8]
];
const CENTER = 4;
const BACK_LEFT = 10;
const BACK_RIGHT = 14;

// [fichier, échelle] : les billes de snooker ont un peu plus de marge
// transparente que les billes numérotées.
const BALLS = {
  free: ['grise.png', 1],
  solid: ['pleine.png', 1],
  stripe: ['rayee.png', 1],
  red: ['rouge.png', 1.06],
  yellow: ['jaune.png', 1.05]
};
const ball = (v) => (typeof v === 'number' ? [`bille_${v}.png`, 1] : BALLS[v]);

const BLACKBALL = 'yellow red yellow yellow 8 red red yellow red yellow yellow red red yellow red'
  .split(' ')
  .map((v) => (v === '8' ? 8 : v));

const RACKS = {
  pool: { [CENTER]: 8, [BACK_LEFT]: 'solid', [BACK_RIGHT]: 'stripe' },
  chicago: { 0: 1, [BACK_LEFT]: 2, [BACK_RIGHT]: 3, [CENTER]: 15 },
  blackball: Object.fromEntries(BLACKBALL.map((v, i) => [i, v]))
};

function html(special) {
  const imgs = POSITIONS.map(([x, y], i) => {
    const [file, k] = ball(special[i] ?? 'free');
    const src = `data:image/png;base64,${readFileSync(join(assets, file)).toString('base64')}`;
    // 34,5 % × 38,6 % : l'image (marge transparente comprise) pour que les
    // billes se touchent
    return `<img src="${src}" style="position:absolute;left:${x}%;top:${y}%;width:${34.5 * k}%;height:${38.6 * k}%;transform:translate(-50%,-50%)">`;
  }).join('');
  return `<html><body style="margin:0;background:transparent"><div id="rack" style="position:relative;width:300px;height:268px;margin:12px">${imgs}</div></body></html>`;
}

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined
});
const page = await browser.newPage({ viewport: { width: 330, height: 300 }, deviceScaleFactor: 2 });
for (const [game, special] of Object.entries(RACKS)) {
  await page.setContent(html(special));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const path = join(assets, `rack_${game}.png`);
  // marge de 6 px : les ombres des billes du bord ne sont pas coupées
  await page.screenshot({
    path,
    omitBackground: true,
    clip: { x: 6, y: 6, width: 312, height: 280 }
  });
  console.log(path);
}
await browser.close();
