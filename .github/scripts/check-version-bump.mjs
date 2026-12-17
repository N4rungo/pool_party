// Vérifie que la version de sveltekit/package.json est plus grande que celle de
// la branche cible. Usage : node check-version-bump.mjs <version cible> <version PR>
const [base, head] = process.argv.slice(2);
const parse = (v) => v.split('.').map(Number);
const [a, b] = [parse(base), parse(head)];
const cmp = b.map((n, i) => n - a[i]).find((d) => d !== 0) ?? 0;
if (cmp > 0) {
  console.log(`Version ${base} → ${head} : OK`);
} else {
  console.error(
    `La version doit augmenter (main : ${base}, cette PR : ${head}).\n` +
      'Dans sveltekit/ : npm version patch --no-git-tag-version (ou minor / major).'
  );
  process.exit(1);
}
