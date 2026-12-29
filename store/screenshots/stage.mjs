// Mises en scène des captures (téléphone dans un décor, avec une légende),
// à partir des captures brutes de capture.mjs et des légendes de captions.json.
//
// Usage (depuis la racine du dépôt) :
//   node store/screenshots/stage.mjs              → tous les styles, fr et en
//   node store/screenshots/stage.mjs cadre fr     → un seul style, une seule langue
// Résultat : store/screenshots/staged/<style>/<langue>/<nom>.png, 1080 × 1920.
import { mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..', '..', 'sveltekit');
const { chromium } = createRequire(join(app, 'package.json'))('@playwright/test');
const captions = JSON.parse(readFileSync(join(here, 'captions.json'), 'utf8'));
const W = 1080;
const H = 1920;

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// en data: URL : une page créée par setContent ne peut pas lire de fichiers locaux
const url = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;

const BASE_CSS = `
  * { margin: 0; box-sizing: border-box; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; position: relative;
         font-family: 'Arial Rounded MT Bold', 'Nunito', Arial, sans-serif; color: #fff; }
  .title { font-size: 84px; font-weight: 800; line-height: 1.05; color: #ffd54f;
           text-shadow: 0 0 30px rgba(255, 213, 79, 0.35); }
  .sub { font-size: 44px; line-height: 1.25; color: rgba(255, 255, 255, 0.85); margin-top: 22px; }
  .phone { position: absolute; background: #0b0b0b; border-radius: 74px; padding: 22px;
           box-shadow: 0 40px 90px rgba(0, 0, 0, 0.55), inset 0 0 0 3px #2b2b2b; }
  .phone img { display: block; width: 100%; border-radius: 54px; }
  .felt { background: radial-gradient(ellipse at 50% 30%, #2e7a48 0%, #1e5c34 45%, #0f3a20 100%); }
`;

/** Les styles : chacun reçoit la capture (ou les captures) et la légende. */
const STYLES = {
  // 1 · Légende en haut, téléphone droit, coupé en bas
  cadre: ({ img, title, sub }) => `
    <body class="felt">
      <div style="position:absolute;top:120px;left:80px;right:80px;text-align:center">
        <div class="title">${title}</div><div class="sub">${sub}</div>
      </div>
      <div class="phone" style="left:150px;top:440px;width:780px"><img src="${img}"></div>
    </body>`,
  // 2 · Fond sombre, légende à gauche, téléphone incliné
  incline: ({ img, title, sub }) => `
    <body style="background:linear-gradient(160deg,#16351f 0%,#0a1a10 60%,#050c08 100%)">
      <div style="position:absolute;top:130px;left:90px;right:90px">
        <div class="title" style="font-size:90px">${title}</div>
        <div class="sub" style="font-size:42px">${sub}</div>
      </div>
      <div class="phone" style="left:210px;top:560px;width:760px;transform:rotate(-7deg)">
        <img src="${img}"></div>
    </body>`,
  // 3 · Capture plein écran, légende dans un bandeau en bas
  bandeau: ({ img, title, sub }) => `
    <body style="background:#0f3a20">
      <img src="${img}" style="position:absolute;top:0;left:0;width:${W}px">
      <div style="position:absolute;left:0;right:0;bottom:0;height:560px;
                  background:linear-gradient(to bottom,rgba(5,15,9,0) 0%,rgba(5,15,9,0.92) 38%,#050f09 100%)"></div>
      <div style="position:absolute;left:70px;right:70px;bottom:110px;text-align:center">
        <div class="title">${title}</div><div class="sub">${sub}</div>
      </div>
    </body>`
};

/** « 7 thèmes » : trois téléphones en éventail, le vert au centre. */
const themesPage = ({ imgs, title, sub }) => `
  <body class="felt">
    <div style="position:absolute;top:120px;left:80px;right:80px;text-align:center">
      <div class="title">${title}</div><div class="sub">${sub}</div>
    </div>
    <div class="phone" style="left:-40px;top:700px;width:560px;transform:rotate(-10deg)"><img src="${imgs[0]}"></div>
    <div class="phone" style="left:560px;top:700px;width:560px;transform:rotate(10deg)"><img src="${imgs[2]}"></div>
    <div class="phone" style="left:250px;top:600px;width:580px;z-index:2"><img src="${imgs[1]}"></div>
  </body>`;

const [onlyStyle, onlyLang] = process.argv.slice(2);
const styles = onlyStyle ? [onlyStyle] : Object.keys(STYLES);
const langs = onlyLang ? [onlyLang] : ['fr', 'en'];

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}
);
const page = await browser.newPage({ viewport: { width: W, height: H } });
async function render(html, out) {
  mkdirSync(dirname(out), { recursive: true });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head>${html}</html>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.screenshot({ path: out });
  console.log('✓', out.slice(here.length + 1));
}
try {
  for (const lang of langs) {
    const raw = join(here, 'raw', lang);
    if (!existsSync(raw)) throw new Error(`pas de captures brutes en ${lang} : lancer capture.mjs`);
    for (const style of styles) {
      for (const f of readdirSync(raw).filter((n) => n.endsWith('.png'))) {
        const key = f.replace('.png', '');
        const [title, sub] = captions[key][lang].map(esc);
        await render(STYLES[style]({ img: url(join(raw, f)), title, sub }), join(here, 'staged', style, lang, f));
      }
    }
    const t = join(raw, 'themes');
    if (existsSync(t)) {
      const [title, sub] = captions.themes[lang].map(esc);
      const imgs = [join(t, '4-snooker-break-blue.png'), join(raw, '4-snooker-break.png'), join(t, '4-snooker-break-red.png')].map(url);
      await render(themesPage({ imgs, title, sub }), join(here, 'staged', 'themes', lang, '8-themes.png'));
    }
  }
} finally {
  await browser.close();
}
