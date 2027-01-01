// Génère les images de mise en place affichées dans les règles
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
const dataUri = (file) =>
  `data:image/png;base64,${readFileSync(join(assets, file)).toString('base64')}`;

// Part de l'image occupée par la bille (le reste est une marge transparente,
// plus ou moins large selon l'image). Sert à donner la même taille visible
// à toutes les billes.
const VISIBLE = {
  'grise.png': 0.566,
  'pleine.png': 0.566,
  'rayee.png': 0.566,
  'rouge.png': 0.534,
  'jaune.png': 0.539,
  'verte.png': 0.515,
  'marron.png': 0.52,
  'bleue.png': 0.56,
  'rose.png': 0.56,
  'noire.png': 0.556,
  'blanche.png': 0.6
};
const NAMED = {
  free: 'grise.png',
  solid: 'pleine.png',
  stripe: 'rayee.png',
  red: 'rouge.png',
  yellow: 'jaune.png',
  green: 'verte.png',
  brown: 'marron.png',
  blue: 'bleue.png',
  pink: 'rose.png',
  black: 'noire.png',
  cue: 'blanche.png'
};
const fileOf = (v) => (typeof v === 'number' ? `bille_${v}.png` : NAMED[v]);

/** Image d'une bille de diamètre visible d (px), centrée en (x, y). */
function ballImg(v, x, y, d) {
  const file = fileOf(v);
  const size = d / (VISIBLE[file] ?? 0.566);
  return `<img src="${dataUri(file)}" style="position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px">`;
}

/**
 * Centres des billes, rangée par rangée en partant du sommet (index 0),
 * de gauche à droite. rows : nombre de billes par rangée.
 */
function layout(rows, d) {
  const out = [];
  rows.forEach((count, r) => {
    for (let i = 0; i < count; i++) {
      out.push([(i - (count - 1) / 2) * d, (r * d * Math.sqrt(3)) / 2]);
    }
  });
  return out;
}

const TRIANGLE = (n) => Array.from({ length: n }, (_, i) => i + 1);
const D = 58.6; // diamètre visible d'une bille (px CSS, image rendue en ×2)

/** Page d'un rack : billes qui se touchent, rien d'autre. */
function rackPage(rows, special) {
  const pts = layout(rows, D);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = D / 2 + 14; // ombres comprises
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  // même largeur de toile que le triangle de 15 : les règles réduisent
  // l'image à la largeur de l'écran, les billes gardent ainsi la même
  // taille d'un jeu à l'autre
  const natural = Math.max(...xs) - left + pad;
  const width = Math.max(natural, 4 * D + 2 * pad);
  const shift = (width - natural) / 2;
  const height = Math.max(...ys) - top + pad;
  const imgs = pts
    .map(([x, y], i) => ballImg(special[i] ?? 'free', x - left + shift, y - top, D))
    .join('');
  return {
    html: `<div style="position:relative;width:${width}px;height:${height}px">${imgs}</div>`,
    width,
    height
  };
}

/**
 * Table de snooker vue de dessus, zone de baulk en bas : couleurs sur leurs
 * mouches, 15 rouges derrière la rose. Les billes sont agrandies (à
 * l'échelle, elles seraient à peine visibles).
 */
function snookerPage() {
  const W = 300; // surface de jeu (px)
  const H = 2 * W;
  const rail = 22;
  const d = 16;
  const x = (f) => rail + f * W; // f : fraction de la largeur
  const y = (f) => rail + f * H; // f : fraction de la longueur, 0 = côté noire
  const baulk = y(1 - 0.207);
  const dRadius = 0.164 * W;
  const reds = layout(TRIANGLE(5), d)
    .map(([px, py]) => [x(0.5) + px, y(0.25) - d * 1.02 - py])
    .map(([px, py]) => ballImg('red', px, py, d))
    .join('');
  const colours = [
    ['black', 0.5, 0.091],
    ['pink', 0.5, 0.25],
    ['blue', 0.5, 0.5],
    ['brown', 0.5, 1 - 0.207],
    // vue depuis le baulk : jaune à droite du D, verte à gauche
    ['yellow', 0.5 + 0.164, 1 - 0.207],
    ['green', 0.5 - 0.164, 1 - 0.207]
  ]
    .map(([c, fx, fy]) => ballImg(c, x(fx), y(fy), d))
    .join('');
  const pocket = (px, py) =>
    `<div style="position:absolute;left:${px - 13}px;top:${py - 13}px;width:26px;height:26px;border-radius:50%;background:#0b0b0b;box-shadow:inset 0 2px 4px #000"></div>`;
  const pockets = [
    [x(0) + 3, y(0) + 3],
    [x(1) - 3, y(0) + 3],
    [x(0) - 2, y(0.5)],
    [x(1) + 2, y(0.5)],
    [x(0) + 3, y(1) - 3],
    [x(1) - 3, y(1) - 3]
  ]
    .map(([px, py]) => pocket(px, py))
    .join('');
  const width = W + 2 * rail;
  const height = H + 2 * rail;
  const html = `<div style="position:relative;width:${width}px;height:${height}px;border-radius:16px;background:linear-gradient(135deg,#8a5227,#5b3214);box-shadow:0 4px 12px rgba(0,0,0,.5)">
  <div style="position:absolute;left:${rail}px;top:${rail}px;width:${W}px;height:${H}px;background:radial-gradient(ellipse at 50% 45%,#2f8a45,#1d6531);box-shadow:inset 0 0 12px rgba(0,0,0,.45)"></div>
  <div style="position:absolute;left:${rail}px;top:${baulk}px;width:${W}px;height:0;border-top:1.5px solid rgba(255,255,255,.75)"></div>
  <div style="position:absolute;left:${x(0.5) - dRadius}px;top:${baulk - dRadius}px;width:${2 * dRadius}px;height:${2 * dRadius}px;border:1.5px solid rgba(255,255,255,.75);border-radius:50%;clip-path:inset(50% 0 0 0);box-sizing:border-box"></div>
  ${pockets}${reds}${colours}
</div>`;
  return { html, width, height };
}

const BLACKBALL = 'yellow red yellow yellow 8 red red yellow red yellow yellow red red yellow red'
  .split(' ')
  .map((v) => (v === '8' ? 8 : v));

// index : rangée par rangée depuis le sommet (triangle de 15 : 4 = centre,
// 10 et 14 = coins arrière)
const PAGES = {
  pool: () => rackPage(TRIANGLE(5), { 4: 8, 10: 'solid', 14: 'stripe' }),
  chicago: () => rackPage(TRIANGLE(5), { 0: 1, 10: 2, 14: 3, 4: 15 }),
  blackball: () => rackPage(TRIANGLE(5), Object.fromEntries(BLACKBALL.map((v, i) => [i, v]))),
  // losange : la 1 devant, la 9 au centre
  nineball: () => rackPage([1, 2, 3, 2, 1], { 0: 1, 4: 9 }),
  // triangle de 10 : la 1 devant, la 10 au milieu de la 3e rangée
  tenball: () => rackPage(TRIANGLE(4), { 0: 1, 4: 10 }),
  snooker: snookerPage
};

const only = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH || undefined
});
const page = await browser.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 2 });
for (const [game, build] of Object.entries(PAGES)) {
  if (only.length && !only.includes(game)) continue;
  const { html, width, height } = build();
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><div style="position:absolute;left:10px;top:10px">${html}</div></body></html>`
  );
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const path = join(assets, `rack_${game}.png`);
  // 10 px de marge : l'ombre portée du bord n'est pas coupée
  await page.screenshot({
    path,
    omitBackground: true,
    clip: { x: 0, y: 0, width: Math.ceil(width) + 20, height: Math.ceil(height) + 20 }
  });
  console.log(path);
}
await browser.close();
