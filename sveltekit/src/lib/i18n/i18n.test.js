// Les deux langues doivent avoir exactement les mêmes clés et les mêmes variables.
import { describe, it, expect } from 'vitest';
import fr from './fr.json';
import en from './en.json';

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
