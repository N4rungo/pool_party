// Les deux langues doivent avoir exactement les mêmes clés et les mêmes variables.
import { describe, it, expect } from 'vitest';
import fr from './fr.json';
import en from './en.json';
import { frenchSpaces } from '../../../scripts/french-typography.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function flatten(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]
  );
}
// Une variable est `{x}` ou `{x, plural, …}` ; le texte des branches d'un
// pluriel (`{# partie}`, `{Aucune partie}`) n'en est pas une.
const vars = (s) =>
  typeof s === 'string' ? [...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort() : [];

describe('i18n', () => {
  const F = Object.fromEntries(flatten(fr));
  const E = Object.fromEntries(flatten(en));

  it('mêmes clés en FR et EN', () => {
    expect(Object.keys(E).filter((k) => !(k in F))).toEqual([]);
    expect(Object.keys(F).filter((k) => !(k in E))).toEqual([]);
  });

  it('mêmes variables {x} dans chaque traduction', () => {
    const diff = Object.keys(F).filter((k) => k in E && vars(F[k]).join() !== vars(E[k]).join());
    expect(diff).toEqual([]);
  });

  it('aucune traduction vide', () => {
    expect(
      Object.entries(F)
        .filter(([, v]) => v === '')
        .map(([k]) => k)
    ).toEqual([]);
    expect(
      Object.entries(E)
        .filter(([, v]) => v === '')
        .map(([k]) => k)
    ).toEqual([]);
  });
});

// Chaque clé écrite en toutes lettres dans le code ($t('a.b'), tr('a.b'),
// _t()('a.b')…) existe : une clé renommée ou mal tapée s'afficherait telle
// quelle (« rds.outcome.levelUpTitle ») au lieu du texte.
describe('clés utilisées dans le code', () => {
  const src = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(svelte|js)$/.test(f) && !/\.test\.js$/.test(f))
    .map((f) => [f, readFileSync(join(src, f), 'utf8')]);
  const leaves = new Set(flatten(fr).map(([k]) => k));
  const branches = new Set(
    [...leaves].flatMap((k) =>
      k
        .split('.')
        .slice(0, -1)
        .map((_, i, a) => a.slice(0, i + 1).join('.') + '.')
    )
  );
  // $t('x'), tr('x'), _t('x'), t('x'), _t()('x') — et 'préfixe.' + variable
  const CALL = /(?:\$t|\btr|\b_t|\bt|_t\(\))\(\s*'([a-zA-Z0-9_.]+)'/g;

  it('les fichiers sont bien lus', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('chaque clé existe en français (donc en anglais)', () => {
    const missing = files.flatMap(([f, text]) =>
      [...text.matchAll(CALL)]
        .map((m) => m[1])
        .filter((k) => (k.endsWith('.') ? !branches.has(k) : !leaves.has(k)))
        .map((k) => `${f} : ${k}`)
    );
    expect(missing).toEqual([]);
  });
});

// Espaces insécables du français (voir scripts/french-typography.mjs) : un
// « ! » ou un « : » ne doit jamais partir seul à la ligne.
describe('typographie française', () => {
  const rulesDir = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    'static',
    'rules',
    'fr'
  );
  const texts = [
    ...flatten(fr).filter(([, v]) => typeof v === 'string'),
    ...readdirSync(rulesDir).map((f) => [`règles ${f}`, readFileSync(join(rulesDir, f), 'utf8')])
  ];

  it('espaces insécables devant ! ? ; : et dans les guillemets', () => {
    const wrong = texts.filter(([, v]) => frenchSpaces(v) !== v).map(([k]) => k);
    expect(wrong, 'corriger avec : node scripts/french-typography.mjs').toEqual([]);
  });

  it('la correction ne touche ni l’heure, ni les liens, ni les tableaux markdown', () => {
    expect(frenchSpaces('À 10:30, voir https://exemple.fr')).toBe(
      'À 10:30, voir https://exemple.fr'
    );
    expect(frenchSpaces('| a | b |\n| :--- | ---: |')).toBe('| a | b |\n| :--- | ---: |');
    expect(frenchSpaces('Prêt ? Go ! Note : « oui »...')).toBe(
      'Prêt\u202f? Go\u202f! Note\u00a0: «\u00a0oui\u00a0»…'
    );
  });
});
