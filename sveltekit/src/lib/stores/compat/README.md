# Données de compatibilité

Chaque fichier `v<version>.json` contient ce qu'une version publiée de
l'appli a écrit dans `localStorage` après une utilisation normale : profils,
parties terminées, match en cours, partie sauvegardée, progression RDS,
réglages.

`src/lib/stores/compat.test.js` (tests unitaires) et `e2e/compat.spec.js`
(appli complète) vérifient que la version actuelle relit ces données sans
rien perdre. **Si un de ces tests échoue, une mise à jour ferait perdre des
données aux joueurs.** Il faut alors une migration (relire l'ancien format et
le convertir), jamais une modification de ces fichiers.

## Quand ajouter un fichier

Quand une version publiée change le format d'une donnée enregistrée : on
garde les anciens fichiers et on en ajoute un pour la nouvelle version.
Le générateur rejoue une utilisation normale et relève les données :

```bash
COMPAT_FIXTURE=1.6.22 npx playwright test compat-fixture
```

(À lancer sur le code de la version concernée, une fois construit.)
