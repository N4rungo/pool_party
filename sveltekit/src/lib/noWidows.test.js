// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { noWidowsHtml } from './noWidows.js';

const NB = '&nbsp;'; // le HTML écrit l'espace insécable ainsi

describe('noWidowsHtml', () => {
  it('lie les deux derniers mots', () => {
    expect(noWidowsHtml('<p>Empochez les rayées, puis la 8.</p>')).toBe(
      `<p>Empochez les rayées, puis la${NB}8.</p>`
    );
  });
  it('à travers les balises (gras, puis ponctuation)', () => {
    expect(noWidowsHtml('<li>Puis <strong>bille en main</strong>.</li>')).toBe(
      `<li>Puis <strong>bille en${NB}main</strong>.</li>`
    );
    expect(noWidowsHtml('<td>Bille <em>main</em></td>')).toBe(`<td>Bille${NB}<em>main</em></td>`);
  });
  it('ignore les espaces et sauts de ligne de fin', () => {
    expect(noWidowsHtml('<p>un deux trois\n</p>')).toBe(`<p>un deux${NB}trois\n</p>`);
  });
  it('une liste imbriquée est traitée à part', () => {
    expect(
      noWidowsHtml('<ul><li>Groupes de billes :<ul><li>la 8 est retirée</li></ul></li></ul>')
    ).toBe(`<ul><li>Groupes de billes${NB}:<ul><li>la 8 est${NB}retirée</li></ul></li></ul>`);
  });
  it('un seul mot, ou rien : inchangé ; titres non concernés', () => {
    for (const html of [
      '<p>Seul</p>',
      '<p></p>',
      '<p> espace</p>',
      '<h1>🎱 Billard américain</h1>'
    ])
      expect(noWidowsHtml(html)).toBe(html);
  });
});
