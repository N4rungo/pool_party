# Play Console : réponses aux formulaires

Les réponses à recopier dans la Play Console, dans l'ordre où elle les pose. Les
libellés de la Console changent de temps en temps : si une question est formulée
autrement, la réponse reste la même sur le fond (voir « Ce que fait l'appli », en
bas, pour justifier chaque réponse).

Suivi du projet : [`play-store.md`](play-store.md). Textes et images de la fiche : [`store/`](../store/README.md).

## 1. Créer l'appli

| Question                         | Réponse                                                                     |
| -------------------------------- | --------------------------------------------------------------------------- |
| Nom de l'appli                   | `Pool Party – Scores billard`                                               |
| Langue par défaut                | Français (France) – fr-FR                                                   |
| Appli ou jeu                     | **Appli** (c'est un compteur de score, pas un jeu vidéo)                    |
| Gratuite ou payante              | **Gratuite** ⚠️ définitif : une appli gratuite ne peut plus devenir payante |
| Déclarations (règles, export US) | Cocher les deux                                                             |

« Gratuite » n'empêche pas d'ajouter plus tard un achat intégré (l'idée d'achat
« soutien ») : seul le prix de téléchargement est figé.

## 2. Contenu de l'appli (Règles et programmes › Contenu de l'appli)

### Règles de confidentialité

- URL : `https://n4rungo.github.io/pool_party/privacy`

### Accès à l'appli

- **Toutes les fonctionnalités sont disponibles sans restriction d'accès** (pas de
  compte, pas de mot de passe, rien à fournir aux testeurs de Google)

### Annonces

- **Non, mon appli ne contient pas d'annonces**

### Classification du contenu (questionnaire IARC)

- Adresse e-mail : `poolparty.saint399@passinbox.com` (le certificat y est envoyé)
- Catégorie : **toutes les autres catégories d'applis** (utilitaire : ni jeu, ni réseau
  social, ni actualités, ni divertissement)
- Toutes les questions : **Non**
  - violence, peur, sexualité, grossièretés, drogues, alcool, tabac : non (« Killer »
    et « Cutthroat » ne sont que des noms de jeux de billard)
  - jeux d'argent, réels ou simulés : non (on compte des points, aucune mise)
  - les utilisateurs peuvent-ils interagir ou échanger du contenu : non
  - partage de la position, achats numériques, accès libre à Internet : non
- Résultat attendu : **PEGI 3**, ESRB **Tout public (Everyone)**, USK 0

### Public cible et contenu

- Tranches d'âge : **13-15 ans, 16-17 ans, 18 ans et plus** (rien en dessous de 13 ans :
  cela ferait entrer l'appli dans le programme « Familles », aux règles plus strictes)
- L'appli pourrait-elle attirer involontairement les enfants : **Non** (pas de
  personnages, pas de dessin animé, sujet adulte : le billard)

### Appli d'actualités

- **Non**

### Sécurité des données

- L'appli collecte-t-elle ou partage-t-elle des types de données utilisateur requis :
  **Non**
- Pourquoi : pour Google, une donnée est « collectée » seulement si elle quitte
  l'appareil. Les profils, l'historique et les réglages restent dans le stockage local
  du téléphone, sans compte ni serveur. Les questions suivantes (chiffrement,
  suppression des données) ne sont alors pas posées.
- Aperçu attendu sur la fiche : « Aucune donnée collectée », « Aucune donnée partagée
  avec des tiers »

### Identifiant publicitaire

- L'appli utilise-t-elle un identifiant publicitaire : **Non** (aucune bibliothèque de
  publicité ou de mesure d'audience, pas de permission `AD_ID`)

### Applis gouvernementales, fonctionnalités financières, santé

- Appli gouvernementale : **Non**
- Fonctionnalités financières : **aucune**
- Fonctionnalités de santé : **aucune**

## 3. Fiche du Play Store (Accroître le nombre d'utilisateurs › Présence sur le Play Store)

### Fiche principale (fr-FR)

| Champ                 | Fichier                                      |
| --------------------- | -------------------------------------------- |
| Nom de l'appli        | `store/listing/fr/title.txt`                 |
| Description courte    | `store/listing/fr/short.txt`                 |
| Description complète  | `store/listing/fr/full.txt`                  |
| Icône de l'appli      | `store/graphics/icon-512.png`                |
| Image de présentation | `store/graphics/banner-fr.png`               |
| Captures de téléphone | `store/screenshots/staged/cadre/fr/` (1 à 8) |
| Captures de tablette  | aucune pour l'instant (plus tard)            |

### Traduction anglaise

- Ajouter la langue **Anglais (États-Unis) – en-US**, et pas seulement « Royaume-Uni » :
  en-US est la version montrée par défaut à la plupart des anglophones. Les textes,
  écrits avec l'orthographe britannique (« colour »), conviennent aux deux.
- Mêmes champs avec les fichiers `en` : `store/listing/en/`, `banner-en.png`,
  `store/screenshots/staged/cadre/en/`
- L'icône est la même pour toutes les langues

### Paramètres de la fiche

| Champ          | Réponse                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Catégorie      | Appli › **Sports**                                                                             |
| Tags           | jusqu'à 5, choisis dans la liste de Google : ceux qui parlent de sport, de score ou de billard |
| Adresse e-mail | `poolparty.saint399@passinbox.com` (obligatoire, publique)                                     |
| Site web       | laisser vide (on ne met pas la version web en avant)                                           |
| Téléphone      | laisser vide                                                                                   |

## 4. Prix et disponibilité

- Prix : **gratuite**
- Pays : **tous** (Production › Pays et régions, et la même chose pour chaque piste de
  test)

## Ce que fait l'appli (pour justifier les réponses)

Vérifié dans le code (version 1.6.20) :

- **Aucune requête réseau vers un serveur.** Le seul `fetch` lit les règles des jeux,
  embarquées dans l'appli (`RulesViewer.svelte`). Le seul lien sortant est le `mailto:`
  de contact.
- **Stockage uniquement local** (`localStorage`) : profils (un nom), historique,
  partie en cours, réglages, progression RDS.
- **Permissions Android** : `INTERNET` (ajoutée d'office par Capacitor, inutilisée) et
  `VIBRATE` (retour tactile, désactivable). Pas de localisation, de caméra, de contacts,
  ni de `AD_ID`.
- **Bibliothèques natives** : Capacitor (`app`, `splash-screen`) et `keep-awake`
  (écran allumé pendant la partie). Aucune publicité, aucune mesure d'audience, aucun
  rapport de plantage envoyé.
- **Version Android visée** : API 37 (`targetSdkVersion`), minimum API 26.

⚠️ Si l'une de ces choses change (achat « soutien », publicité, envoi de rapports de
plantage, compte en ligne…), il faut mettre à jour la sécurité des données, la
classification du contenu (achats numériques) et la politique de confidentialité
**avant** de publier la version.
