# Publication sur le Google Play Store

Document de suivi : décisions prises, roadmap, et tout ce qu'il ne faut pas oublier.
À mettre à jour au fil du projet.

## Décisions

| Sujet                          | Décision                                                                                                                                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technique                      | **Capacitor 9** : l'appli Android embarque tout le site (pas de TWA : le site est sur un sous-chemin de GitHub Pages, qui ne peut pas servir `/.well-known/assetlinks.json` à la racine)                       |
| Nom sur le Play Store          | **Pool Party – Scores billard** (nom sous l'icône : « Pool Party »)                                                                                                                                            |
| Identifiant du paquet          | **`io.github.n4rungo.poolparty`** ⚠️ définitif une fois envoyé                                                                                                                                                 |
| Version de sortie              | **2.0.0** ; étapes intermédiaires en 1.6.x                                                                                                                                                                     |
| Compte Play Console            | Personnel → **test fermé obligatoire : au moins 12 testeurs pendant 14 jours d'affilée**                                                                                                                       |
| E-mail de contact (public)     | **poolparty.saint399@passinbox.com**, adresse dédiée (pas l'adresse perso) : bulle d'infos de l'accueil, politique de confidentialité, fiche du Store                                                          |
| Données de la PWA              | **Pas d'export / import** : l'appli Android démarre avec un stockage vide                                                                                                                                      |
| Bouton « retour » Android      | Ferme d'abord une fenêtre ouverte. En partie, il fait comme le bouton accueil du jeu (confirmation). Sur l'accueil, il ferme l'appli                                                                           |
| Fonctions natives              | **Écran toujours allumé pendant une partie** et **vibration sur les actions**, activés par défaut, désactivables dans Réglages                                                                                 |
| Orientation                    | Portrait sur téléphone, libre sur tablette                                                                                                                                                                     |
| Langues de la fiche            | Français + anglais                                                                                                                                                                                             |
| Pays                           | Tous                                                                                                                                                                                                           |
| Monétisation                   | **2.0.0 gratuite, sans pub.** Idées pour plus tard (par mise à jour) : achat « soutien » à très petit prix pour un déblocage complet, éventuellement pub ou limite de profils. Voir « Monétisation plus tard » |
| Politique de confidentialité   | Page de l'appli : `https://n4rungo.github.io/pool_party/privacy`, traduite, accessible aussi depuis Réglages                                                                                                   |
| Catégorie                      | Sports                                                                                                                                                                                                         |
| Public cible                   | 13 ans et plus (pas de règles « Familles »)                                                                                                                                                                    |
| Captures d'écran               | Téléphone d'abord (tablettes plus tard), générées automatiquement, thème vert                                                                                                                                  |
| Clé d'envoi (upload key)       | Créée **sur le PC du propriétaire**, gardée en lieu sûr, déposée dans les secrets GitHub. Jamais dans le repo                                                                                                  |
| Tests pendant le développement | APK de test fabriqué par la CI, installé sur le téléphone                                                                                                                                                      |
| Envoi sur le Play Store        | À la main au début (le 1er envoi doit l'être), automatisation plus tard                                                                                                                                        |

## Roadmap

### Phase 0 : préparatifs (propriétaire)

- [ ] Terminer les validations restantes du compte Play Console
- [x] Créer l'adresse e-mail de contact dédiée
- [ ] Lister 15 à 20 testeurs (compte Google + téléphone Android) : il en faut au moins 12 inscrits pendant 14 jours d'affilée

### Phase 1 : appli web (code)

- [x] **1.6.1** : page « Confidentialité » (`/privacy`, fr + en), lien depuis Réglages
- [x] **1.6.2** : réglages « Écran toujours allumé » et « Vibration », qui marchent déjà dans la PWA (API Screen Wake Lock et Vibration du navigateur ; pas de vibration sur iPhone)

### Phase 2 : appli Android (code)

- [x] **1.6.3** : intégration de Capacitor 9 (build « appli » sans le préfixe `/pool_party` ni service worker, projet `android/`, icônes, écran de démarrage, affichage bord à bord, bouton retour, orientation) ; numéro de version Android calculé depuis la version (1.6.3 → 10603) ; CI qui fabrique l'APK de test
- [x] **1.6.4** : écran allumé par Android (plugin `@capacitor-community/keep-awake`, branché dans `#lib/native.js`). La vibration du navigateur marche déjà dans l'appli : elle suit le réglage « retour tactile » d'Android, pas besoin de plugin
- [x] **1.6.5** : correctifs de fin de match (pas de reprise proposée après un match terminé ; boutons « 🏠 Accueil » et emojis harmonisés)
- [x] **1.6.6** : CI qui fabrique l'AAB signé pour le Play Store (et un APK signé pour l'essayer), sur main et à la demande
- [x] Propriétaire : créer la clé d'envoi et la déposer dans les secrets GitHub (voir « Clé d'envoi » plus bas)
- [x] **1.6.7** : bulle d'infos de l'accueil : mode d'emploi express et contact (appli et web ; l'installation de la PWA reste en tête sur le web) ; adresse de contact dans la politique de confidentialité
- [x] **1.6.8 → 1.6.18** : améliorations après les premières parties réelles
  - Matchs : ordre de casse alterné ; au 5-Ball, bille de choc propre à chaque joueur
  - Jusqu'à 15 joueurs dans tous les jeux (16 avant la 1.6.20), avec un avertissement au-delà du nombre conseillé ; un nom saisi compte comme invité par défaut ; on peut continuer après le premier gagnant pour les places suivantes
  - Astuces « 💡 Bon à savoir » au lancement de chaque jeu (désactivables) et depuis les règles
  - Règles de jeu : Snooker « coup multiple » (rouges seulement), Killer jokers en choix libre par défaut, Chicago bille empochée sur faute (remise en jeu ou perdue)
  - Couleurs plus sobres (« Faute » en rouge sourd, « Rack raté » en gris) ; historique : « supprimer les parties récentes » et filtre 24h dans les stats

### Phase 3 : fiche du Play Store

Tout est rangé dans le dossier `store/` du dépôt (textes, script des captures, images, source de la bannière).

- [x] **1.6.19** : meilleur break de chaque joueur dans le récap des matchs (pour les jeux qui s'y prêtent), à faire avant les captures
- [x] **1.6.20** : limite de joueurs ramenée de 16 à 15, comme les billes d'un triangle (description longue et capture n° 3 mises à jour)
- [x] **1.6.21** : Cutthroat plus lisible : rappel des coins du triangle en grand, billes plus grosses et centrées (sur deux lignes équilibrées si besoin), plage de numéros de chaque joueur, zoom sur les billes d'un joueur en touchant son nom (capture n° 2 mise à jour)
- [x] **1.6.22** : RDS : composition des racks du 8-ball (pleines et rayées génériques dans le rack, légende « X pleines · X rayées · la 8 », placement libre), « 3 racks sur 3 ! » quand les 3 sont réussis, message spécial au niveau 16
- [x] **1.6.23** : données plus robustes : module de sauvegarde commun, entrées illisibles écartées sans planter (original gardé en copie de secours), noms de joueurs comme « __proto__ » ou « constructor » gérés, progression RDS supprimée avec le profil, tests de compatibilité sur les données réelles de la 1.6.22
- [x] **1.6.24** : tests aux limites : 15 joueurs aux noms piégés dans chaque jeu (lancement, affichage, reprise), parcours profils → statistiques, 4 tailles d'écran sans débordement, build Android vérifié (fichiers, images, règles), garde-fou des clés de traduction, parties simulées à 15 joueurs
- [x] **1.6.25** : finitions : espaces insécables du français (textes et règles, vérifiées par un test), derniers textes traduits (Fermer, Filtres, Bientôt, chargement et erreur des règles), 3 colonnes sur tablette au Cutthroat dès 5 joueurs, 10 coups annulables dans tous les jeux, ménage (clés et libellés inutilisés, capture égarée)
- [x] **1.6.26** : RDS : rayées et pleines bien distinctes (anthracite sur blanc franc, style des vraies billes, sans gros reflet), bande un peu plus étroite ; images générées par scripts/rds-balls.py
- [x] **1.6.27** : annulation commune à tous les jeux (games/undo.js) au lieu de 10 copies, testée jeu par jeu (y compris après reprise d'une partie sauvegardée) ; les parties en cours d'une version précédente restent annulables
- [x] **1.6.28** : jamais un mot seul en fin de ligne : rappel du RDS raccourci, messages sur toute la largeur (ils n'avaient que la moitié de l'écran), text-wrap pretty/balance, deux derniers mots liés dans les règles ; outil scripts/find-widows.mjs
- [x] **1.6.29** : stats utiles seulement : plus de score max/moyen au Killer (vies), au Casin et au 5-Ball, plus de score dans l'historique du Killer, du Casin et du 5-Ball ; la carambole gagne score et séries dans le classement (table GAME_STATS)
- [x] **1.6.30** : Chicago : break en cours sous les cartes et meilleur break dans chaque carte (comme le snooker), dans l'écran de victoire, le récap de match, les stats et le classement
- [x] **1.6.31** : historique détaillé : onglet Historique dans les stats (toutes les parties, filtres par jeu et période), un appui déplie la partie (ordre d'arrivée, scores et breaks quand ils ont un sens) ; même liste dans la fiche du joueur
- [x] **1.6.32** : filtres des stats plus compacts : jeux et tris sur une ligne qui glisse (fondu sur les bords, le choix reste visible), périodes en barre segmentée, sur les 3 onglets
- [x] **1.6.33** : harmonisation des textes : noms de jeux traduits depuis une seule source (menu, écrans, stats, historique, règles), titre des règles avec l’icône du jeu, vocabulaire unifié (empocher / pocket, bille la plus basse, parties), pluriels, guillemets et emojis cohérents
- [x] **1.6.34** : triangles des règles dans le style du RDS (Pool, Chicago, Blackball), générés par `scripts/render-racks.mjs` ; mise en place du Chicago précisée (1 devant, 2 et 3 aux coins, 15 au centre)
- [x] **1.6.35** : images de mise en place pour le 9-Ball (losange), le 10-Ball et le Snooker (table avec les mouches) ; 10 au milieu de la 3e rangée ; 14-1 : ordre libre
- [x] **1.6.36** : Chicago de 2 à 4 joueurs : objectif (120 / N) + 1, places suivantes tant qu’elles sont atteignables, classement au score dès qu’il est figé, ordre gardé ou retiré au sort entre les parties d’un match ; score max / moyen sur les parties à 2 seulement
- [x] **1.6.37** : Chicago en équipes (3 ou 4 joueurs, 2 contre 2 ou 2 contre 1) : objectif 61 par équipe, équipes qui alternent et joueurs qui tournent, cartes d’équipe avec le détail de chaque joueur ; stats : victoires et breaks seulement ; le triangle passe en priorité sur un écran bas (cartes resserrées puis défilantes, joueur en cours toujours visible)
- [x] **1.6.38** : Chicago : triangle adaptatif ; espacement normal sur les grands écrans, billes resserrées (zone à toucher de 56 à 38 px, taille visible inchangée) avant de resserrer puis rogner les cartes quand la hauteur manque
- [x] **1.6.39** : match à 3 ou 4 joueurs : « 🔀 Nouvel ordre » change toujours l’ordre (à 3 joueurs, les deux autres échangent leur place ; en équipes, au moins une équipe change)
- [x] **1.6.40** : question « 🔀 Ordre de jeu » entre les parties d’un match (3 joueurs ou plus, ordre aléatoire) étendue au Snooker, au 5 Ball, au Casin, au 14-1, à la carambole et au Killer ; composant et logique partagés
- [x] **1.6.41** : Snooker en équipes (3 joueurs ou plus : équipes qui alternent A1, B1, A2, B2, fautes pour l’équipe adverse, cartes par équipe comme au Chicago) ; plus de bille 🎱 devant le joueur actif des équipes du Chicago
- [x] **1.6.42** : noms d’équipe tirés au sort parmi des duos de pierres précieuses (Saphir / Rubis, Lapis / Grenat…) à la place de « Équipe A / B », dans tous les jeux en équipes
- [x] **1.6.43** : Snooker en équipes : bouton 🔀 compact pour tirer les équipes (comme au Pool), plus de ligne « Fautes adverses », rappel raccourci ; tirages au sort jamais identiques deux fois de suite (équipes au hasard, ordre de jeu, casseur)
- [x] **1.6.44** : fiche joueur des stats : onglets « Par jeu » / « Historique » et pilules de jeux qui glissent, comme les stats globales ; filtres jeu et période dans l’historique du joueur
- [x] Textes fr + en : titre (30 caractères), description courte (80), description longue (4000)
  - Titre fr « Pool Party – Scores billard », en « Pool Party – Billiards Scores »
  - Description courte fr : « Le compteur de score pour vos parties de billard, du 8-Ball au Snooker. »
  - Ton : celui de l'appli (vouvoiement, simple), avec un peu de dynamisme ; pas de mention de la version web
- [x] Captures téléphone (style « cadre » : légende + téléphone sur fond feutre), générées par script, fr et en, dans `store/screenshots/` :
  1. Accueil (5-Ball et Snooker en favoris)
  2. Un jeu par type de table (Cutthroat, Snooker, Casin), en éventail
  3. Killer à 8 joueurs
  4. 9-Ball en équipes (2 contre 2)
  5. Règles du Pool, jusqu'au schéma du triangle
  6. Récap d'un match en BO 5
  7. Statistiques d'un joueur (avec son niveau RDS)
  8. Le même écran dans 3 thèmes
  - Tablettes 7" / 10" : plus tard
- [x] Icône 512×512 (logo sur fond feutre) et bannière 1024×500 (logo, nom, accroche et rangée de billes, fr et en), dans `store/graphics/`. Bannière avec deux captures inclinées gardée en réserve
- [ ] Formulaires de la Play Console ([réponses prêtes](play-console.md)) : sécurité des données (aucune collecte), classification du contenu (IARC), public cible (13 ans et plus), publicités (aucune), accès à l'appli (aucun compte nécessaire)

### Phase 4 : test interne

- [ ] Premier envoi manuel de l'AAB sur la piste « Test interne »
- [ ] À vérifier : installation, hors ligne dès le 1er lancement, sauvegarde de partie, bouton retour, écran allumé, vibrations et leurs réglages, tablette

### Phase 5 : test fermé (⏰ 14 jours au minimum)

- [ ] Piste « Test fermé », lien d'inscription envoyé aux testeurs
- [ ] **Ne jamais mettre le test en pause** : ça remet le compteur à zéro. On peut publier des corrections pendant le test
- [ ] Noter les retours des testeurs : Google pose des questions dessus lors de la demande de production

### Phase 6 : production

- [ ] Demander l'accès à la production (questionnaire sur le test fermé)
- [ ] Sortie **2.0.0**, éventuellement en déploiement progressif

### Phase 7 : après la sortie

- Chaque année, **avant fin août** : cibler la version d'Android exigée par Google (Android 16 / API 36 pour les nouvelles applis et les mises à jour à ce jour), ce qui veut dire mettre Capacitor à jour
- Automatiser l'envoi des versions depuis GitHub (compte de service Google Cloud)
- La PWA continue de se mettre à jour toute seule sur GitHub Pages

## Monétisation plus tard : à savoir avant de décider

- On peut **ajouter** des achats ou des pubs plus tard, par une mise à jour. En revanche, une appli publiée gratuite ne peut jamais devenir payante à l'achat.
- **Achat « soutien » (Google Play Billing)** :
  - Google prend 15 % ;
  - il faut un profil de paiement dans la Play Console ;
  - vendre fait de vous un « commerçant » au sens européen : **adresse et téléphone affichés publiquement** sur la fiche ;
  - le prix minimum dépend du pays, à vérifier dans la Play Console le moment venu.
- **Pubs (AdMob)** :
  - collecte de l'identifiant publicitaire, donc formulaire de sécurité des données et politique de confidentialité plus lourds ;
  - demande de consentement RGPD obligatoire en Europe ;
  - pas de pub hors ligne, alors que l'appli est surtout utilisée hors ligne.
- Le jour venu : prévoir une version de test et refaire le formulaire de sécurité des données.

## Clé d'envoi (à faire une fois, sur le PC)

La clé d'envoi prouve à Google que c'est bien toi qui envoies l'appli. Google signe ensuite l'appli avec sa propre clé (Play App Signing). Elle ne quitte jamais ton PC et les secrets GitHub : ni le dépôt, ni une conversation.

1. **keytool** (fourni avec Java) : dans PowerShell, `keytool -help`. S'il est introuvable :

   ```powershell
   winget install EclipseAdoptium.Temurin.21.JDK
   ```

   puis fermer et rouvrir PowerShell.

2. **Créer la clé**, dans un dossier hors du dépôt :

   ```powershell
   mkdir $HOME\pool-party-cle
   cd $HOME\pool-party-cle
   keytool -genkeypair -v -keystore pool-party-upload.jks -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Pool Party"
   ```

   keytool demande un **mot de passe** (deux fois) : en choisir un solide, et le noter dans un gestionnaire de mots de passe.

3. **Sauvegarder** `pool-party-upload.jks` et son mot de passe, par exemple dans le gestionnaire de mots de passe ou sur un stockage personnel. Une clé perdue se remplace, mais la demande à Google prend quelques jours.

4. **Copier la clé en texte** (base64) dans le presse-papiers :

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\pool-party-cle\pool-party-upload.jks")) | Set-Clipboard
   ```

5. **Secrets GitHub** : dépôt → _Settings_ → _Secrets and variables_ → _Actions_ → _New repository secret_, trois fois :

   | Nom                         | Valeur                             |
   | --------------------------- | ---------------------------------- |
   | `ANDROID_KEYSTORE_BASE64`   | coller le presse-papiers (étape 4) |
   | `ANDROID_KEYSTORE_PASSWORD` | le mot de passe de l'étape 2       |
   | `ANDROID_KEY_ALIAS`         | `upload`                           |

6. Vider le presse-papiers : `Set-Clipboard -Value $null`.

Ensuite, à chaque merge sur main (ou avec le bouton _Run workflow_ du workflow **Android**), le run produit l'artefact `pool-party-<version>-release` :

- `pool-party-<version>.aab` : le fichier à envoyer dans la Play Console ;
- `pool-party-<version>.apk` : la même appli, signée, pour l'essayer sur le téléphone. Elle n'a pas la même signature que l'APK de test : il faut d'abord **désinstaller l'APK de test**, ce qui efface ses données.

## Informations utiles

- Le nom du paquet ne dépend d'aucun site : on peut déplacer ou supprimer la page GitHub Pages sans toucher à l'appli. Seule l'URL de la politique de confidentialité doit rester valide (on peut la modifier dans la Play Console).
- Sur GitHub Pages, chaque repo a sa propre adresse (`n4rungo.github.io/<repo>/`) : d'autres projets peuvent cohabiter avec Pool Party.
- La clé d'envoi perdue peut être réinitialisée par Google (Play App Signing), mais c'est long : en garder une copie de sauvegarde.
- Le stockage de l'appli Android est séparé de celui de la PWA : profils et historique ne sont pas partagés entre les deux.

## L'appli Android dans le code

- `sveltekit/capacitor.config.json` : identifiant, nom, couleurs, affichage bord à bord (`SystemBars`), écran de démarrage.
- `sveltekit/android/` : projet Android généré par Capacitor, versionné. Modifications à la main :
  - `MainActivity.java` : portrait sur téléphone, orientation libre sur tablette ;
  - `AndroidManifest.xml` : permission de vibrer ;
  - `app/build.gradle` : version lue dans `package.json` (1.6.3 → code 10603) ;
  - icônes et écran de démarrage, générés par `scripts/android-assets.py` depuis les icônes de la PWA.
- `npm run build:app` fabrique `build-app/` (racine `/`, sans service worker), et `npm run android:sync` le copie dans `android/`.
- `src/lib/app/android.js` n'est chargé que dans l'appli (`__NATIVE_APP__`) : bouton retour (`src/lib/back.js`), écran de démarrage, écran allumé par Android.
- Vibration : si rien ne vibre, vérifier Paramètres Android → Son et vibreur → Vibreur et retour haptique → **retour tactile** (à 0, aucune vibration, même dans l'appli).
- CI : `.github/workflows/android.yml` fabrique l'APK de test à chaque PR et sur main (onglet Actions → le run → _Artifacts_).
- Compiler sur son PC (facultatif) : installer Android Studio, puis `npm run android:sync` et ouvrir `sveltekit/android/` dans Android Studio.
