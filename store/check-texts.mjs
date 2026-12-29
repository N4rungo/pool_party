// Vérifie les limites de Google Play pour les textes de la fiche :
// titre 30, description courte 80, description longue 4000 caractères.
// Usage : node store/check-texts.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), 'listing');
const LIMITS = { 'title.txt': 30, 'short.txt': 80, 'full.txt': 4000 };
let ok = true;
for (const lang of readdirSync(root)) {
  for (const [file, max] of Object.entries(LIMITS)) {
    const text = readFileSync(join(root, lang, file), 'utf8').trim();
    const n = [...text].length;
    const bad = n > max || (file === 'title.txt' && /\p{Extended_Pictographic}/u.test(text));
    if (bad) ok = false;
    console.log(`${bad ? '✗' : '✓'} ${lang}/${file} : ${n} / ${max}`);
  }
}
process.exit(ok ? 0 : 1);
