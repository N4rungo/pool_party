/**
 * Cherche les « veuves » dans toute l'appli : un texte dont la dernière ligne
 * n'a qu'un seul mot (« … puis la » / « 8. »). Pages, réglages et écran de
 * chaque jeu, niveaux du RDS, règles et astuces, en français et en anglais.
 *
 * Outil de vérification à la main, pas un test : les retours à la ligne
 * dépendent de la police. Pour coller au téléphone, installez Roboto (la
 * police d'Android, qui remplace Arial) ; le script l'impose à la page.
 *
 *   npm run build
 *   node scripts/find-widows.mjs widows.json 360,393,412 fr,en
 *   ONLY=rds node scripts/find-widows.mjs widows.json 412 fr   # un seul jeu
 *
 * Résultat : la liste dans la console, et le détail dans le fichier JSON.
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const app = new URL('..', import.meta.url).pathname;
const { chromium } = createRequire(app + '/package.json')('@playwright/test');
const [outFile, widthsArg = '360,393,412', langsArg = 'fr,en'] = process.argv.slice(2);
const WIDTHS = widthsArg.split(',').map(Number);
const LANGS = langsArg.split(',');
const PORT = Number(process.env.PORT ?? 4194);
const BASE = `http://localhost:${PORT}/pool_party/`;
const ONLY = process.env.ONLY?.split(',');
const GAMES_ALL = [
  'pool',
  'blackball',
  'nineball',
  'tenball',
  'chicago',
  'cutthroat',
  'killer',
  'fiveball',
  'carom',
  'straightpool',
  'snooker',
  'casin',
  'rds'
];
const GAMES = ONLY ? GAMES_ALL.filter((g) => ONLY.includes(g)) : GAMES_ALL;
const SKIP_SHELL = !!ONLY;
const L = {
  fr: {
    input: 'Rechercher ou saisir un nom…',
    next: /^Suivant/,
    launch: /Lancer la partie|Lancer le match/,
    ok: /^Compris$/,
    rules: 'Règles',
    close: 'Fermer',
    confirm: /^(Lancer|Continuer)/
  },
  en: {
    input: 'Search or type a name…',
    next: /^Next/,
    launch: /Start game|Start match/,
    ok: /^Got it$/,
    rules: 'Rules',
    close: 'Close',
    confirm: /^(Start|Continue)/
  }
};

function detect() {
  const BLOCK = (el) => {
    const d = getComputedStyle(el).display;
    return !d.startsWith('inline') || d === 'inline-block' || d === 'inline-flex';
  };
  const blockOf = (node) => {
    let e = node.parentElement;
    while (e && !BLOCK(e)) e = e.parentElement;
    return e;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const groups = new Map();
  for (let n; (n = walker.nextNode());) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('script,style,svg')) continue;
    const b = blockOf(n);
    if (!b) continue;
    if (!groups.has(b)) groups.set(b, []);
    groups.get(b).push(n);
  }
  const out = [];
  for (const [b, nodes] of groups) {
    const cs = getComputedStyle(b);
    if (cs.visibility === 'hidden' || b.getClientRects().length === 0) continue;
    if (cs.whiteSpace === 'nowrap' || cs.textOverflow === 'ellipsis') continue;
    const words = [];
    for (const n of nodes) {
      // mots : séparés par les espaces, insécables comprises (« : », « ! » restent au mot)
      const re = /[^ \t\n\r\u00a0]+/g;
      for (let m; (m = re.exec(n.textContent));) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        const rects = [...r.getClientRects()].filter((x) => x.width > 0);
        if (!rects.length) continue;
        const rc = rects[rects.length - 1];
        words.push({ w: m[0], top: rects[0].top, h: rc.height, lastTop: rc.top });
      }
    }
    if (words.length < 3) continue;
    const lines = [];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      if (!cur || w.top > cur.top + w.h * 0.6) lines.push({ top: w.top, words: [w.w] });
      else cur.words.push(w.w);
      // mot coupé sur deux lignes (césure) : on ignore
    }
    if (lines.length < 2) continue;
    const last = lines[lines.length - 1].words.filter(
      (w) => !/^[«»:;!?.,)(\u202f\u2060–—-]+$/.test(w)
    );
    if (last.length === 1) {
      const text = nodes
        .map((n) => n.textContent)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      out.push({
        text: text.slice(0, 160),
        last: last[0],
        lines: lines.length,
        tag:
          b.tagName.toLowerCase() +
          (b.className && typeof b.className === 'string' ? '.' + b.className.split(' ')[0] : '')
      });
    }
  }
  return out;
}

const srv = spawn('node', ['e2e/ghpages-server.js', String(PORT)], { cwd: app, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const found = new Map();
const note = (where, lang, width, list) => {
  for (const f of list) {
    const k = lang + '|' + f.text;
    if (!found.has(k)) found.set(k, { ...f, lang, where: new Set(), widths: new Set() });
    found.get(k).where.add(where);
    found.get(k).widths.add(width);
  }
};
const timeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function scan(page, where, lang, width) {
  await page.waitForTimeout(350);
  note(where, lang, width, await page.evaluate(detect));
}

async function newPage(lang, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 915 } });
  await ctx.addInitScript((lang) => {
    localStorage.setItem('pool_party_lang', lang);
    // pas de bulles d'astuces automatiques : on les ouvre exprès
    localStorage.setItem(
      'pool_party_tips_hidden',
      JSON.stringify([
        'pool',
        'blackball',
        'nineball',
        'tenball',
        'chicago',
        'cutthroat',
        'killer',
        'fiveball',
        'carom',
        'straightpool',
        'snooker',
        'casin',
        'rds'
      ])
    );
  }, lang);
  const page = await ctx.newPage();
  // police du téléphone (Android : Arial → Roboto)
  await page.addInitScript(() => {
    const s = document.createElement('style');
    s.textContent = '*{font-family:Roboto !important}';
    document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s));
  });
  return { ctx, page };
}

for (const lang of LANGS)
  for (const width of WIDTHS) {
    const T = L[lang];
    const { ctx, page } = await newPage(lang, width);
    if (!SKIP_SHELL)
      try {
        for (const p of ['', 'players', 'stats', 'settings', 'privacy']) {
          await page.goto(BASE + p);
          await page.waitForLoadState('networkidle');
          await scan(page, '/' + p, lang, width);
        }
        // règles et astuces de chaque jeu, depuis l'accueil
        await page.goto(BASE);
        await page.waitForLoadState('networkidle');
        const cards = page.getByRole('button', { name: T.rules, exact: true });
        const n = await cards.count();
        for (let i = 0; i < n; i++) {
          await cards.nth(i).click();
          await page
            .locator('.rules-content h1, .rules-content h2')
            .first()
            .waitFor()
            .catch(() => {});
          await scan(page, `règles #${i + 1}`, lang, width);
          const tips = page.locator('.rules-tips-link');
          if (await tips.count()) {
            await tips.click();
            await scan(page, `astuces #${i + 1}`, lang, width);
            await page
              .getByRole('button', { name: T.ok })
              .last()
              .click()
              .catch(() => {});
          }
          await page
            .getByRole('dialog')
            .getByRole('button', { name: T.close })
            .first()
            .click()
            .catch(() => page.keyboard.press('Escape'));
          await page.waitForTimeout(200);
        }
      } catch (e) {
        console.error('shell', lang, width, e.message);
      }
    await ctx.close();

    for (const g of GAMES) {
      const { ctx, page } = await newPage(lang, width);
      try {
        await timeout(
          (async () => {
            await page.goto(BASE + g);
            await page.waitForLoadState('networkidle');
            for (let step = 0; step < 6; step++) {
              await scan(page, `${g} réglages ${step + 1}`, lang, width);
              // champs de nom vides : remplis un par un (un nom validé devient une étiquette)
              for (let i = 0; i < 20; i++) {
                const inputs = page.getByPlaceholder(T.input);
                let target = null;
                for (let j = 0, k = await inputs.count(); j < k; j++)
                  if (!(await inputs.nth(j).inputValue())) {
                    target = inputs.nth(j);
                    break;
                  }
                if (!target) break;
                await target.fill(`Joueur${i + 1}`);
                await target.press('Enter');
                await page.waitForTimeout(80);
              }
              const launch = page.getByRole('button', { name: T.launch });
              if (await launch.count()) {
                await launch.click();
                const d = page.getByRole('dialog').getByRole('button', { name: T.confirm });
                if (await d.count()) await d.first().click();
                break;
              }
              const next = page.getByRole('button', { name: T.next });
              if (!(await next.count())) break;
              await next.last().click();
            }
            await page
              .getByRole('dialog')
              .getByRole('button', { name: T.ok })
              .click({ timeout: 1500 })
              .catch(() => {});
            await scan(page, `${g} partie`, lang, width);
            if (g === 'rds') {
              // tous les niveaux : le rappel des règles change à chaque niveau
              for (let lv = 2; lv <= 16; lv++) {
                await page.evaluate(() => localStorage.removeItem('pool_party_saved_game'));
                await page.goto(BASE + 'rds');
                await page.waitForLoadState('networkidle');
                const inp = page.getByPlaceholder(T.input);
                await inp.fill('Invité');
                await inp.press('Enter');
                for (let i = 1; i < lv; i++)
                  await page.getByRole('button', { name: '+', exact: true }).last().click();
                await page.getByRole('button', { name: T.launch }).click();
                await page
                  .getByRole('dialog')
                  .getByRole('button', { name: T.ok })
                  .click({ timeout: 1500 })
                  .catch(() => {});
                await scan(page, `rds niveau ${lv}`, lang, width);
              }
            }
          })(),
          90000
        );
      } catch (e) {
        console.error(g, lang, width, e.message);
      }
      await ctx.close();
    }
  }
await browser.close();
srv.kill();
const rows = [...found.values()].map((f) => ({
  ...f,
  where: [...f.where].slice(0, 4).join(', '),
  widths: [...f.widths].sort().join('/')
}));
rows.sort((a, b) => a.lang.localeCompare(b.lang) || a.where.localeCompare(b.where));
writeFileSync(outFile, JSON.stringify(rows, null, 1));
for (const r of rows)
  console.log(`[${r.lang}] ${r.widths}px  «${r.last}»  ${r.tag}  (${r.where})\n      ${r.text}`);
console.log(rows.length, 'cas');
