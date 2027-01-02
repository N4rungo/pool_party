# Snooker
> Objectif 147 points, le grand classique anglais.

## 🎯 But du jeu
Marquer **plus de points** que vos adversaires en empochant des billes dans un ordre précis : alternance rouge / couleur, puis les couleurs dans l'ordre.

## 🎱 Mise en place
- **2 à 4 joueurs**
- **15 billes rouges** (1 pt chacune) + **6 couleurs** :

| Bille | Points |
|---|---|
| 🟡 Jaune | 2 |
| 🟢 Verte | 3 |
| 🟫 Marron | 4 |
| 🔵 Bleue | 5 |
| 🌸 Rose | 6 |
| ⚫ Noire | 7 |

- Mode de jeu **Simple** ou **Expert** (choisi à la création) — ça change la gestion des fautes.

Les rouges sont groupées en triangle derrière la rose ; chaque couleur a sa **mouche** (zone de baulk en bas) :

![Mise en place du snooker]({{base}}/assets/rack_snooker.png)

## ▶️ Comment jouer
Le snooker se joue en deux phases.

### Phase 1 — Alternance rouge / couleur
Tant qu'il reste des rouges sur la table :
1. **Rouge** d'abord (+1 pt). La rouge empochée reste hors-jeu.
2. **Couleur** ensuite (+ ses points). La couleur est **remise sur sa case** après chaque coup.
3. **Rouge** à nouveau, et on recommence.

Vous continuez à jouer tant que vous empochez dans le bon ordre. Dès que vous ratez ou empochez dans le mauvais ordre, la main passe.

### Phase 2 — Les couleurs dans l'ordre
Quand toutes les rouges sont empochées, on attaque les couleurs **dans l'ordre croissant de points** : jaune → verte → marron → bleue → rose → noire. Cette fois, **les couleurs ne sont plus remises** : une couleur empochée disparaît.

## ⚠️ Les fautes
Une faute donne des points à l'adversaire (à tous les autres joueurs à 3 joueurs ou plus, à l'équipe adverse en équipes).
La pénalité est de **4 points minimum**, ou la valeur de la bille concernée si elle est plus élevée (donc max 7 pts).

### Mode 🟢 Simple
Les points de pénalité sont **automatiquement attribués** aux autres joueurs. Le joueur qui a fait la faute passe la main. Simple, rapide.

### Mode 🔴 Expert
Le joueur lésé a un **vrai choix** :
- **Prendre les points** (comme en mode simple), puis tour normal.
- **Faire rejouer** le fautif, au choix :
  - depuis la **position d'origine** : les billes empochées pendant la faute sont replacées, et le fautif rejoue le même coup ;
  - depuis la **nouvelle position** : la table reste telle qu'après la faute (les rouges tombées restent hors-jeu), et le fautif doit viser une rouge. C'est tactique !
- **Free ball** : si la position empêche de viser une bille légale (snookered), désigner n'importe quelle bille comme bille libre, qui vaut alors les points de la bille normalement visée.

## 🏆 Victoire
Quand toutes les billes sont empochées (ou que les autres joueurs déclarent forfait pour cause de score insuffisant à rattraper), **le plus haut score gagne**. 🥳

En cas d'**égalité**, deux options :
- **Remettre la noire en jeu** : seuls les joueurs à égalité la jouent, le premier est tiré au sort. Le premier qui l'empoche gagne ; une faute fait perdre (les points de la faute vont aux autres joueurs à égalité).
- **Déclarer match nul** : la partie compte comme une victoire pour chaque joueur à égalité.

## 👥 En équipes
À partir de 3 joueurs, activez **👥 Mode équipe** : deux équipes (2 contre 2, 3 contre 2…). Touchez **A / B** à côté d'un joueur pour changer son équipe.
- **Ordre de jeu** : les équipes alternent, et chacune fait tourner ses joueurs : A1, B1, A2, B2… Dans une équipe d'un seul joueur, il joue à chaque tour de son équipe.
- **Score** : les points des joueurs d'une équipe s'additionnent. Les points d'une faute vont à l'**équipe adverse**.
- **Égalité** : la noire remise en jeu se dispute entre les deux équipes, en continuant la rotation ; l'équipe qui commence est tirée au sort.
- **Stats** : les victoires et les meilleurs breaks comptent pour chaque joueur, pas le score.

## 💡 Exemple — un break à 35 points
Léa empoche : rouge (+1), noire (+7), rouge (+1), noire (+7), rouge (+1), noire (+7), rouge (+1), bleue (+5), rouge (+1), bleue (+5) → break de **35 points**.
Elle rate le coup suivant : la main passe à Tom. Mais Léa garde ses 35 points.
