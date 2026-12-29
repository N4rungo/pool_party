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

## À venir

- `screenshots/` : captures téléphone, générées par un script (fr et en)
- `graphics/` : icône 512×512 et bannière 1024×500
