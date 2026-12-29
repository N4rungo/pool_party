# Fiche du Google Play Store

Tout ce qui sert à la fiche de l'appli sur le Play Store : textes, captures, visuels.
Le suivi du projet (décisions, étapes) est dans [`docs/play-store.md`](../docs/play-store.md).

## Textes (`listing/`)

Un dossier par langue (`fr`, `en`), un fichier par champ de la Play Console, à copier-coller tel quel :

| Fichier     | Champ de la Play Console | Limite          |
| ----------- | ------------------------ | --------------- |
| `title.txt` | Nom de l'appli           | 30 caractères   |
| `short.txt` | Description courte       | 80 caractères   |
| `full.txt`  | Description complète     | 4000 caractères |

Pas d'emoji dans le titre, pas de superlatif (« n° 1 », « la meilleure »), pas de mention de la version web.

Après une modification, vérifier les limites :

```bash
node store/check-texts.mjs
```

## Captures d'écran (`screenshots/`)

Huit captures téléphone, en français et en anglais, dans l'ordre de la fiche :

1. Accueil (5-Ball et Snooker en favoris)
2. Un jeu par type de table : Cutthroat, Snooker, Casin, en éventail
3. Killer à 8 joueurs
4. 9-Ball en équipes
5. Règles du Pool, jusqu'au schéma du triangle
6. Récap d'un match de 14-1 en BO 5
7. Statistiques d'un joueur
8. Le même écran dans 3 thèmes, en éventail

Les fichiers à envoyer sur la Play Console sont dans `staged/cadre/<langue>/` (1080 × 1920).

Pour les refaire, après une modification de l'interface :

```bash
cd sveltekit && npm run build && cd ..
node store/screenshots/capture.mjs   # captures brutes : raw/<langue>/ (1080 × 2160)
node store/screenshots/stage.mjs     # mises en scène : staged/cadre/<langue>/
```

- Les légendes sont dans `screenshots/captions.json`.
- `capture.mjs 3 fr` refait seulement la capture n° 3, en français.
- `stage.mjs incline` ou `stage.mjs bandeau` produit les deux autres styles essayés, qui ne sont pas versionnés.

## Mettre la fiche à jour après une modification de l'appli

1. Chercher dans `listing/` et `screenshots/captions.json` ce qui décrit la fonction modifiée.
2. `node store/check-texts.mjs` vérifie les longueurs.
3. Refaire les captures (voir plus haut). Le hasard est fixé : seules les images
   vraiment changées apparaissent dans `git status`, les autres restent identiques au
   pixel près.
4. Sur la Play Console, ne remplacer que ces textes et ces images, dans les deux langues.
   Une modification de la fiche passe en examen chez Google, comme une version, mais
   elle ne demande pas de nouvelle version de l'appli.

## Icône et bannière (`graphics/`)

| Fichier                    | Champ de la Play Console             | Format                  |
| -------------------------- | ------------------------------------ | ----------------------- |
| `icon-512.png`             | Icône de l'appli                     | 512 × 512, PNG 32 bits  |
| `banner-fr.png`, `-en.png` | Image de présentation (selon langue) | 1024 × 500, PNG 24 bits |

L'icône est un carré plein : Google arrondit les coins lui-même. Le nom de la bannière
est écrit en Nunito (`graphics/fonts/`, licence SIL OFL).

Pour les refaire :

```bash
node store/graphics/make.mjs               # versions retenues
node store/graphics/make.mjs --proposals   # toutes les propositions, dans graphics/proposals/
```
