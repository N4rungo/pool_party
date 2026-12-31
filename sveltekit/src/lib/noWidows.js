/**
 * Pas de mot seul sur la dernière ligne : dans chaque paragraphe, élément de
 * liste et cellule de tableau, les deux derniers mots sont liés par une
 * espace insécable (ils passent à la ligne ensemble). Les titres ne sont pas
 * concernés (text-wrap: balance, app.css).
 */
const BLOCKS = 'p, li, td, th';

/** @param {ParentNode} root */
export function noWidows(root) {
  for (const block of root.querySelectorAll(BLOCKS)) {
    // nœuds de texte du bloc lui-même (pas ceux d'une sous-liste)
    /** @type {Text[]} */
    const texts = [];
    const walker = (block.ownerDocument ?? document).createTreeWalker(block, 4 /* SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement?.closest(BLOCKS) === block) texts.push(/** @type {Text} */ (n));
    }
    // dernière espace ordinaire entre deux mots, en partant de la fin
    let wordAfter = false; // un mot dans un nœud plus loin
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i].data;
      const core = t.replace(/[ \t\n]+$/, ''); // sans les espaces de fin
      // « Bille <em>main</em> » : l'espace de fin est la bonne
      if (wordAfter && core.length < t.length && core.trim()) {
        texts[i].data = core + '\u00a0';
        break;
      }
      const at = Math.max(core.lastIndexOf(' '), core.lastIndexOf('\n'), core.lastIndexOf('\t'));
      if (at >= 0) {
        const before = core.slice(0, at).trim() || texts.slice(0, i).some((n) => n.data.trim());
        if (before) texts[i].data = core.slice(0, at) + '\u00a0' + t.slice(at + 1);
        break;
      }
      if (core.trim()) wordAfter = true;
    }
  }
}

/** Version chaîne HTML (règles rendues par marked). */
export function noWidowsHtml(html) {
  if (typeof document === 'undefined') return html;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  noWidows(tpl.content);
  return tpl.innerHTML;
}
