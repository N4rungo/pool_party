/**
 * Typographie française : espaces insécables devant la ponctuation haute,
 * pour qu'un « ! » ou un « : » ne parte jamais seul à la ligne.
 *   - espace fine insécable (U+202F) devant ! ? ;
 *   - espace insécable (U+00A0) devant : et à l'intérieur des guillemets « »
 * Une espace ordinaire déjà présente est remplacée ; on n'en ajoute pas
 * là où il n'y en avait pas (« 10:30 », « https:// »).
 *
 * Fichiers : src/lib/i18n/fr.json et static/rules/fr/*.md.
 * Vérifié par src/lib/i18n/i18n.test.js. Usage : node scripts/french-typography.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

export const NNBSP = '\u202f';
export const NBSP = '\u00a0';

/** Corrige un texte français. */
export function frenchSpaces(text) {
  return (
    text
      .replace(/ ([!?;])/g, `${NNBSP}$1`)
      // « : » de ponctuation, pas l'alignement d'un tableau markdown (« :--- »)
      .replace(/ :(?![-:|])/g, `${NBSP}:`)
      .replace(/« /g, `«${NBSP}`)
      .replace(/ »/g, `${NBSP}»`)
      .replace(/\.\.\.(?=["\s]|$)/g, '…')
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = [
    'src/lib/i18n/fr.json',
    ...readdirSync('static/rules/fr').map((f) => `static/rules/fr/${f}`)
  ];
  for (const f of files) {
    const before = readFileSync(f, 'utf8');
    const after = f.endsWith('.json')
      ? JSON.stringify(
          JSON.parse(before, (_k, v) => (typeof v === 'string' ? frenchSpaces(v) : v)),
          null,
          2
        ) + '\n'
      : frenchSpaces(before);
    if (after !== before) {
      writeFileSync(f, after);
      console.log(`corrigé : ${f}`);
    }
  }
}
