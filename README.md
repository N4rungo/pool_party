# 🎱 Pool Party

Application web de scoring pour différentes variantes de billard, pensée pour **une soirée entre amis avec un seul téléphone partagé**.

Installable comme PWA sur Android et iOS — fonctionne hors ligne.

---

## 🎮 Jeux disponibles

### Billard américain
| Jeu | Principe |
|---|---|
| **Killer** | Chaque joueur a des vies — perd une vie à chaque manque. Dernier survivant gagne. |
| **Cutthroat** | Trois groupes de billes, élimination progressive. |
| **Chicago** | Premier à 61 points. |
| **Pool** | Pleines ou Rayées — empochez votre groupe puis la 8. |
| **9 Ball** | La 9 est votre seule cible ; ordre croissant obligatoire. |
| **10 Ball** | Même principe que le 9 Ball avec 10 billes. |
| **14-1 Continu** | Score cible par joueur, suivi des breaks. |

### Billard anglais
| Jeu | Principe |
|---|---|
| **Blackball** | Jaunes ou Rouges — empochez votre groupe puis la noire. |

### Billard français
| Jeu | Principe |
|---|---|
| **Carambole** | Touchez les deux billes adverses avec la bille blanche. |
| **Casin** | Le français revisité — scoring matriciel par actions. |
| **5-Ball** | 5 billes, score à descendre à 0 pile. Logique fléchettes : bust à 1, 2 ou 4. |

### Snooker
| Jeu | Principe |
|---|---|
| **Snooker** | Objectif 147 points. Modes simple et expert (avec free ball). |

---

## ✨ Fonctionnalités

- **Gestion des joueurs** — carnet persistant, réutilisable d'une partie à l'autre
- **Historique & statistiques** — suivi des parties par joueur et par jeu
- **Favoris** — épinglez vos jeux préférés en haut de la liste
- **Filtres** — filtrez par nombre de joueurs et type de table
- **Règles intégrées** — fiche de règles accessible depuis chaque jeu
- **7 thèmes de tapis** — vert, rouge, bleu, gris, violet, noir, camel
- **Bilingue FR / EN** — interface et règles disponibles en français et anglais
- **PWA** — installable sur l'écran d'accueil, fonctionne hors ligne

---

## 🛠️ Stack technique

- **SvelteKit** (Svelte 5, en runes : `$props`, `$state`, `$derived`, callbacks `onxxx` et snippets ; l'ancienne syntaxe est refusée à la compilation) — framework front-end
- **svelte-i18n** — internationalisation (fichiers `src/lib/i18n/fr.json` / `en.json`)
- **localStorage** — persistance des joueurs, historique, favoris, thème, langue et partie en cours
- **Vite** + `@sveltejs/adapter-static` — build en site statique

---

## 🚀 Développement

Prérequis : **Node 24** (LTS ; Node 22.22 minimum).

```bash
cd sveltekit
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run build      # génère le site statique dans build/
npm run preview    # prévisualise le build
```

### 🧪 Tests

```bash
npm test               # lance tous les tests une fois (Vitest)
npm run test:watch     # relance les tests à chaque modification
npm run coverage       # rapport de couverture dans coverage/
```

Les tests sont à côté du code qu'ils vérifient (`snooker.js` → `snooker.test.js`). Ils couvrent la logique des jeux (`lib/games/`), les stats, les stores, le registre des jeux et la cohérence FR/EN des traductions. Ils décrivent le comportement **actuel** de l'appli : si un test casse après une modification, c'est soit une régression, soit un changement de règle voulu (et dans ce cas on met le test à jour).

#### Tests de bout en bout (Playwright)

```bash
npm run test:e2e                 # build + lance tous les scénarios dans Chromium
npx playwright test snooker      # un seul fichier
npx playwright test --ui         # mode interactif, pour voir ce qui se passe
```

Les scénarios sont dans `e2e/` : ils pilotent un vrai navigateur sur le site buildé (sous `/pool_party/`, comme en production) et jouent des parties complètes — setup, coups, fautes, annulation, victoire, mode match — puis vérifient l'écran et ce qui a été enregistré (historique, profils, progression). L'aléatoire est rendu déterministe (graine fixe) dans `e2e/fixtures.js`.

Ce sont eux qui protègent les pages `.svelte` pendant une refonte, là où les tests unitaires protègent la logique de `lib/`.

#### Qualité du code

```bash
npm run lint      # vérifie le formatage (Prettier) puis lance ESLint
npm run format    # reformate tout le code avec Prettier
npm run check     # svelte-check : types JSDoc, accessibilité, CSS inutilisé
```

Prettier fixe la mise en forme (plus de débat sur les espaces) ; ESLint attrape le code mort et les erreurs classiques ; `svelte-check` repère les props inutilisées, le CSS qui ne s'applique à rien et les soucis d'accessibilité. Les trois doivent être au vert : la CI les lance en premier. Le commit de formatage initial est listé dans `.git-blame-ignore-revs`, pour que `git blame` montre le vrai auteur de chaque ligne.

#### Numéro de version

Le numéro affiché dans l'appli (écran « info ») vient du champ `version` de `sveltekit/package.json`. Chaque PR l'incrémente — la CI des pull requests vérifie qu'il est plus grand que celui de `main` :

- **dernier chiffre** (1.4.0 → 1.4.1) : chaque étape d'un chantier en cours ;
- **deuxième chiffre** (1.4.x → 1.5.0) : à la fin d'un chantier ;
- **premier chiffre** : grosse évolution, décidée au cas par cas.

```bash
npm version patch --no-git-tag-version   # 1.4.0 → 1.4.1
npm version minor --no-git-tag-version   # 1.4.1 → 1.5.0
```

La CI lance d'abord le lint et `svelte-check`, puis les tests unitaires avant le build, puis les tests de bout en bout sur le build : un test rouge bloque le déploiement (le rapport Playwright est alors téléchargeable dans les artefacts du job).

---

## 🗂️ Structure

```
sveltekit/src/
├── app.css                        # Design tokens CSS (couleurs, thèmes)
├── lib/
│   ├── games.js                   # Registre des jeux (GAMES, CATEGORIES, TABLE_TYPES)
│   ├── games/                     # Logique métier par jeu (killer.js, pool.js, …)
│   ├── components/
│   │   ├── icons/                 # Icônes SVG de la barre de navigation
│   │   └── *.svelte               # Composants partagés (GameCard, Overlay, …)
│   ├── session/
│   │   ├── gameSession.svelte.js  # Squelette commun d'une partie : phase, fin, annulation, match
│   │   ├── teams.js               # Répartition des joueurs en équipes A/B
│   │   ├── setup.js               # Réglages en 3 écrans et ordre de jeu des parties d'un match
│   │   └── SessionOverlays.svelte # Écran de victoire, récap de match, récap final
│   ├── pages/                     # Pages de jeu partagées entre plusieurs routes
│   │   ├── WinnerGame.svelte      # 9-Ball, 10-Ball, Pool, Blackball (on déclare le vainqueur)
│   │   ├── winnerGames.js         # … et leur configuration
│   │   ├── BreakGame.svelte       # 14-1 et carambole (score par séries)
│   │   └── breakGames.js          # … et leur configuration
│   ├── styles/
│   │   ├── game.css               # Styles partagés des pages de jeu (réglages, boutons du bas)
│   │   └── shell.css              # Styles partagés des pages hors jeu (pilules, onglets…)
│   ├── i18n/
│   │   ├── fr.json
│   │   └── en.json
│   └── stores/
│       ├── theme.js               # Thème actif + applyTheme()
│       ├── favorites.js           # Jeux favoris
│       ├── history.js             # Historique des parties
│       └── match.js               # Partie en cours
└── routes/
    ├── +layout.svelte             # Racine : init i18n + thème
    ├── (shell)/                   # Pages avec nav bar (accueil, joueurs, stats, réglages)
    │   ├── +layout.svelte
    │   ├── +page.svelte           # Launcher (liste des jeux)
    │   ├── players/
    │   ├── stats/
    │   └── settings/
    └── (games)/                   # Pages de jeu (sans nav bar)
        ├── killer/
        ├── pool/
        └── …
```

---

## ➕ Ajouter un jeu

1. Créer `src/lib/games/mon-jeu.js` avec la logique de partie, et `mon-jeu.test.js` à côté.
2. Enregistrer le jeu dans `src/lib/games.js` (tableau `GAMES`) avec `id`, `name`, `tagline`, `category`, `minPlayers`, `maxPlayers`, `tableTypes`.
3. Créer la page `src/routes/(games)/mon-jeu/+page.svelte`. Elle délègue le squelette commun (fin de partie, historique, annulation de la victoire, mode match, retour accueil) à `createGameSession()` de `#lib/session/gameSession.svelte.js` et affiche `SessionOverlays` : voir `src/lib/pages/WinnerGame.svelte` pour un exemple. Les équipes A/B se gèrent avec `#lib/session/teams.js` ; les réglages en 3 écrans (nombre de joueurs, noms, récap) et l'ordre de jeu en match avec `#lib/session/setup.js` (exemple : la page du Casin). Si le nouveau jeu ressemble à un jeu existant, une entrée de config suffit parfois (`winnerGames.js`, `breakGames.js`). Les classes communes (`setup`, `setup-box`, `setup-sub`, `btn-next`, `btn-fault`…) sont déjà stylées par `#lib/styles/game.css` : la page n'écrit dans son `<style>` que ce qui lui est propre.
4. Ajouter les clés i18n dans `fr.json` et `en.json`.
5. Ajouter les fichiers de règles `static/rules/fr/mon-jeu.md` et `static/rules/en/mon-jeu.md`.

---

## 🎨 Thèmes

Les thèmes sont définis dans `src/lib/stores/theme.js`. Chaque thème surcharge les CSS custom properties de `app.css` via `document.documentElement.style.setProperty()` :

```js
// Variables concernées
--color-pool          // fond principal (tapis)
--color-pool-mid      // fond intermédiaire (cards, overlays)
--color-pool-dark     // fond sombre (header, nav)
--color-pool-dark-rgb // variante RGB pour rgba()
--color-text-rgb      // texte (255,255,255 par défaut — inversé sur thème clair)
--color-gold          // couleur d'accent
--color-gold-rgb      // variante RGB pour rgba()
```
