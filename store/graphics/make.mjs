// Icône 512 × 512 et bannière 1024 × 500 de la fiche du Play Store.
//
// Usage (depuis la racine du dépôt) :
//   node store/graphics/make.mjs              → les versions retenues :
//     store/graphics/icon-512.png, banner-fr.png, banner-en.png
//   node store/graphics/make.mjs --proposals  → toutes les propositions,
//     dans store/graphics/proposals/ (non versionné)
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..', '..', 'sveltekit');
const { chromium } = createRequire(join(app, 'package.json'))('@playwright/test');

const png = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
const asset = (n) => png(join(app, 'static/assets', n));
const LOGO = asset('pool_party.png');
const shot = (lang, f) => png(join(here, '..', 'screenshots', 'raw', lang, f));
const FONT = `data:font/ttf;base64,${readFileSync(join(here, 'fonts/Nunito.ttf')).toString('base64')}`;

const TAGLINE = {
  fr: 'Le compteur de score pour vos parties de billard',
  en: 'The score keeper for your billiards games'
};

const CSS = `
  @font-face { font-family: Nunito; src: url(${FONT}); font-weight: 200 1000; }
  * { margin: 0; box-sizing: border-box; }
  body { overflow: hidden; position: relative; font-family: Nunito, sans-serif; color: #fff; }
  .felt { background: radial-gradient(ellipse at 50% 40%, #2e7a48 0%, #1e5c34 50%, #0f3a20 100%); }
  .flat { background: #1a472a; }
  .name { font-weight: 900; color: #ffd54f; letter-spacing: 6px; text-transform: uppercase;
          text-shadow: 0 0 30px rgba(255, 213, 79, 0.45), 0 4px 0 rgba(0, 0, 0, 0.25); }
  .tag { font-weight: 700; color: rgba(255, 255, 255, 0.88); }
  .ball { position: absolute; filter: drop-shadow(0 8px 10px rgba(0, 0, 0, 0.45)); }
  .phone { position: absolute; background: #0b0b0b; border-radius: 34px; padding: 10px;
           box-shadow: 0 24px 50px rgba(0, 0, 0, 0.55), inset 0 0 0 2px #2b2b2b; }
  .phone img { display: block; width: 100%; border-radius: 25px; }
`;
const ball = (n, x, y, s, r = 0) =>
  `<img class="ball" src="${asset(n)}" style="left:${x}px;top:${y}px;width:${s}px;transform:rotate(${r}deg)">`;

// ── Icône : carré plein, Google arrondit les coins lui-même ──
// Le coin en haut à gauche est rogné d'un pixel : une image entièrement opaque
// serait enregistrée en PNG 24 bits, et Google demande du 32 bits (avec alpha).
// Google arrondit les coins de l'icône : ce pixel ne se voit pas. Le fond est
// sur un bloc, pas sur <body> (son fond serait reporté sur toute la page).
const ICON_CLIP = 'clip-path:polygon(1px 0,100% 0,100% 100%,0 100%,0 1px)';
const ICONS = {
  'icone-a-uni': () => `<body style="width:512px;height:512px">
      <div class="flat" style="position:absolute;inset:0;${ICON_CLIP}"></div>
      <img src="${LOGO}" style="position:absolute;left:46px;top:46px;width:420px"></body>`,
  'icone-b-feutre': () => `<body style="width:512px;height:512px">
      <div class="felt" style="position:absolute;inset:0;${ICON_CLIP}"></div>
      <img src="${LOGO}" style="position:absolute;left:46px;top:46px;width:420px"></body>`
};

// ── Bannière ──
const BANNERS = {
  // A1 : logo à gauche, nom et accroche à droite, quelques billes
  'banniere-a1': (lang) => `<body class="felt" style="width:1024px;height:500px">
      <img src="${LOGO}" style="position:absolute;left:50px;top:80px;width:340px">
      <div style="position:absolute;left:420px;right:40px;top:130px">
        <div class="name" style="font-size:72px;white-space:nowrap">Pool Party</div>
        <div class="tag" style="font-size:30px;margin-top:12px">${TAGLINE[lang]}</div>
      </div>
      ${ball('bille_9.png', 760, 360, 88, -20)}${ball('rouge.png', 862, 392, 70)}${ball('bille_1.png', 680, 392, 66, 15)}
    </body>`,
  // A2 : tout centré, une ligne de billes en bas
  'banniere-a2': (lang) => `<body class="felt" style="width:1024px;height:500px">
      <img src="${LOGO}" style="position:absolute;left:432px;top:30px;width:160px">
      <div style="position:absolute;left:0;right:0;top:200px;text-align:center">
        <div class="name" style="font-size:84px">Pool Party</div>
        <div class="tag" style="font-size:32px;margin-top:6px">${TAGLINE[lang]}</div>
      </div>
      ${['bille_1.png', 'bille_9.png', 'bille_3.png', 'bille_8.png', 'bille_11.png', 'jaune.png', 'rouge.png']
        .map((n, i) => ball(n, 192 + i * 92, 395, 78, i * 23 - 60))
        .join('')}
    </body>`,
  // B1 : texte à gauche, un téléphone incliné à droite, coupé en bas
  'banniere-b1': (lang) => `<body class="felt" style="width:1024px;height:500px">
      <img src="${LOGO}" style="position:absolute;left:60px;top:60px;width:150px">
      <div style="position:absolute;left:60px;width:560px;top:230px">
        <div class="name" style="font-size:76px">Pool Party</div>
        <div class="tag" style="font-size:31px;margin-top:10px">${TAGLINE[lang]}</div>
      </div>
      <div class="phone" style="left:690px;top:50px;width:270px;transform:rotate(8deg)">
        <img src="${shot(lang, 'parts/2-snooker.png')}"></div>
    </body>`,
  // B2 : texte centré, un téléphone incliné de chaque côté
  'banniere-b2': (lang) => `<body class="felt" style="width:1024px;height:500px">
      <div class="phone" style="left:-30px;top:110px;width:250px;transform:rotate(-12deg)">
        <img src="${shot(lang, '3-killer-8-joueurs.png')}"></div>
      <div class="phone" style="left:800px;top:110px;width:250px;transform:rotate(12deg)">
        <img src="${shot(lang, 'parts/2-snooker.png')}"></div>
      <img src="${LOGO}" style="position:absolute;left:442px;top:50px;width:140px">
      <div style="position:absolute;left:230px;right:230px;top:210px;text-align:center">
        <div class="name" style="font-size:70px">Pool Party</div>
        <div class="tag" style="font-size:28px;margin-top:10px">${TAGLINE[lang]}</div>
      </div>
    </body>`
};

// Versions retenues
const FINAL = { icon: 'icone-b-feutre', banner: 'banniere-a2' };
const proposals = process.argv.includes('--proposals');
const out = proposals ? join(here, 'proposals') : here;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}
);
const page = await browser.newPage();
async function render(html, w, h, file, type = 'png') {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>${html}</html>`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  // Google Play : icône en PNG 32 bits (avec alpha, ici opaque), bannière en
  // PNG 24 bits sans transparence
  await page.screenshot({ path: join(out, file), type, omitBackground: w === 512 });
  console.log('✓', file);
}
try {
  if (proposals) {
    for (const [name, html] of Object.entries(ICONS)) await render(html(), 512, 512, `${name}.png`);
    for (const [name, html] of Object.entries(BANNERS))
      for (const lang of ['fr', 'en']) await render(html(lang), 1024, 500, `${name}-${lang}.png`);
  } else {
    await render(ICONS[FINAL.icon](), 512, 512, 'icon-512.png');
    for (const lang of ['fr', 'en']) await render(BANNERS[FINAL.banner](lang), 1024, 500, `banner-${lang}.png`);
  }
} finally {
  await browser.close();
}
