# Le placement de l'arbre

Ce document explique comment une vue de l'arbre est calculée : qui est montré, à quelle rangée, à quelle position, et comment les fils sont tracés. Il dit aussi ce qui fait bouger un placement, comment le voir hors de l'écran et quels défauts sont connus.

Pour le détail des règles en X, la référence est l'en-tête de `blockLayout.js`. Ce document en donne le plan.

## Le trajet, des données aux pixels

| Étape | Fichier, fonction | Entrée → sortie |
|---|---|---|
| 1. Index de la famille | `centredView.js` `familyIndex` | personnes, unions, filiations → parents, enfants, conjoints de chacun |
| 2. Qui est montré | `centredView.js` `centredView` | centre + profondeur → ensemble de personnes |
| 3. Sentiers | `sentiers.js` `computeSentiers`, `keepTrails` | proches cachés au bord de la vue → quelques lignées ajoutées, estompées |
| 4. Rangées et chaînes de couples | `elkLayout.js` `computeLayout` | sous-graphe → nœuds (personne, union, inconnu), rangée de chacun, chaînes de couples ordonnées, arêtes, `coupleBarMeta` |
| 5. Position en X | `blockLayout.js` `computeBlockLayout` | chaînes → X de chaque nœud, renvois, rails des lignes de fratrie |
| 6. Tracé | `renderers.js` `drawCoupleLinks`, `drawFiliations`, `traceSibship` | positions → fils de couple, lignes de fratrie, pastilles de renvoi |

`Galaxy.jsx` enchaîne ces étapes à chaque changement de centre, de profondeur, de données ou de fantômes.

### 1 et 2. Qui est montré

`familyIndex` relie chaque personne à ses parents, ses enfants et ses conjoints. Deux parents d'un même enfant sans union en base (séparés, jamais mariés) forment un couple « séparé » propre au dessin (`separatedPairUnions`, dessiné en pointillés), jamais enregistré.

`centredView` part du centre :
- **auto** (« la famille », par défaut) : la profondeur de liens qui approche le plus 30 personnes (`AUTO_TARGET`), à partir de 2 ;
- **lignée** : ascendants, descendants et leurs conjoints, sans oncle, cousin ni belle-famille ;
- **tout** : toutes les personnes reliées ;
- un nombre : toutes les personnes à ce nombre de liens au plus (parent, enfant, conjoint).

Les conjoints des personnes au bord de la vue viennent avec elles.

### 3. Sentiers

En vue auto et en vue lignée, des proches cachés sont ajoutés, estompés, pour montrer que l'arbre continue (`computeSentiers`). Leur choix dépend des personnes visibles à l'écran et de leur distance au centre de l'écran, donc **de la taille de la fenêtre**.

`keepTrails` garde une lignée si la vue, une fois recalculée avec elle, ne s'élargit pas de plus de `FAMILY_SPREAD`. Ensuite, **le placement final est calculé avec les sentiers dedans** : ce sont des personnes comme les autres pour le calcul, seul le dessin les estompe.

### 4. Rangées et chaînes (`computeLayout`)

- **Rangée** = génération de parenté depuis la personne de référence (le centre) : conjoint 0, parent −1, enfant +1. Les conjoints sont soudés sur la même rangée. Une filiation qui contredit une rangée déjà donnée (cousins de degrés différents) est notée comme un conflit, pas comme un défaut.
- **Nœuds** : une personne, une union entre deux conjoints, un « Inconnu » quand une filiation n'a qu'un parent (union virtuelle `vu-<parent>`).
- **Petit conjoint** : un conjoint isolé (sans parent ni enfant dans la vue) est un petit portrait collé à son partenaire.
- **Chaînes** : sur une rangée, les couples reliés (remariages) forment une chaîne, ordonnée par date de mariage, puis par premier enfant.

`computeLayout` calcule aussi des X (méthode Sugiyama). `computeBlockLayout` les remplace tous. Seuls les rangées, les chaînes et leur ordre (`componentOrderPerGen`) servent.

### 5. Position en X (`computeBlockLayout`)

Un **bloc** est une chaîne de couples avec les blocs de ses enfants en dessous, la chaîne centrée au-dessus. Les fratries sont contiguës et les parents centrés sur leurs enfants par construction.

Les grandes règles, détaillées dans l'en-tête du fichier :
- **Le sang de la référence d'abord.** Ses lignées sont construites en premier. La famille d'un conjoint (belle-famille) se colle à lui, au-dessus et de son côté, en poussant les voisins.
- **Côté des belles-familles.** Chaque belle-famille part du côté opposé au centre de la famille dessinée. Ce côté ne se connaît qu'une fois tout posé : le calcul est refait jusqu'à quatre fois de plus, tant qu'un côté change.
- **Places réservées.** La famille d'un conjoint garde sa place au-dessus de lui, et sa fratrie garde la sienne sur sa rangée, même si un bloc construit avant voulait la prendre.
- **Sablier.** Un couple seul sous ses parents glisse entre ses deux couples de parents quand la place est libre.
- **Famille reliée deux fois** (cousins mariés entre eux) : dessinée une fois, l'autre filiation devient une pastille de renvoi.
- **Ordre stable.** L'ordre ne dépend jamais des effectifs : rangée, année de naissance, identifiant. L'ordre d'une fratrie choisi par la famille (`displayOrder`) est respecté.
- **Écarts.** 30 px entre deux nœuds d'une famille, 60 px entre deux familles.

### 6. Tracé

- **Couple** : un fil de chaque conjoint jusqu'au nœud d'union, en pointillés pour un couple séparé ou un « Inconnu ».
- **Fratrie** : de l'union, un tronc descend de 100 px (moins 6 px par cran de rail, `_railLift`, quand des lignes se chevauchent), une ligne horizontale court jusqu'au plus éloigné des enfants, puis descend sur chacun. Un enfant à moins de 48 px de l'aplomb de l'union reçoit une courbe directe.
- **Renvoi** : une filiation en pastille « Voir les parents », sans fil.

## Ce qui fait bouger un placement

À données égales, le placement change avec :
- le **centre** (la référence : son sang est posé d'abord) ;
- la **profondeur** de la vue ;
- la **taille de la fenêtre**, par les sentiers retenus (étape 3), qui entrent dans le calcul ;
- l'**ordre de fratrie** choisi, les dates de mariage, les fantômes d'une proposition en cours.

## Voir un placement

Une capture d'écran montre une partie de la vue, sans noms lisibles ni coordonnées. Pour regarder un placement entier, ou le faire lire à un assistant, on l'exporte puis on le dessine avec le banc.

1. **Exporter depuis l'app.** Sur la vue voulue, `Alt+Maj+P` télécharge `placement-<id du centre>.json` : ce que l'écran a calculé (personnes de la vue, sentiers compris, nœuds, fils). Depuis la console : `window.parenthesePlacement()`. Le fichier contient les noms de la famille : il reste sur la machine.
2. **Le dessiner.** Dans `tools/layout-bench` : `node --import ./register.mjs voir.mjs <placement.json>`. Dans `out/`, on obtient :
   - `voir-<nom>.png` : la vue entière ;
   - des tranches de 1 600 px quand la vue est plus large ;
   - `voir-<nom>.txt` : les rangées de gauche à droite avec le X de chacun, les foyers, et les défauts numérotés comme sur l'image.
3. **Rejouer.** `--rejouer` recalcule le même placement avec le code du dépôt. Avec `SRC=<autre frontend/src>`, il le recalcule avec une autre version : on vérifie un correctif sur la vue exacte qui posait problème.

Sans l'app : `voir.mjs <arbre du banc> --centre <prénom nom> --vue auto|lignee|tout|<n>` recalcule une vue depuis un arbre du banc, sans sentiers (ils dépendent de l'écran).

Les défauts dessinés sont ceux du banc : invariants (`invariants.mjs`), défauts du tracé (`defects.mjs`), plus une personne de la vue sans aucun fil.

## Défauts connus

| Défaut | Ce qu'on voit | Cause | État |
|---|---|---|---|
| Coparent sans enfant dans la vue | une personne seule, sans fil | `familyIndex` compte un coparent comme un conjoint ; il entre au bord de la vue même quand l'enfant commun n'y est pas | cause trouvée, correctif à faire |
| Fratrie d'un grand-parent du mauvais côté du couple | les lignes de deux couples d'arrière-grands-parents se croisent au-dessus du couple | le frère ou la sœur du grand-parent de gauche est posé à droite du couple, après la fratrie de l'autre conjoint ; ses parents le suivent | cause à trouver dans `blockLayout` |
| Les sentiers déplacent la famille | les ancêtres changent de côté selon la taille de la fenêtre | les proches estompés entrent dans le calcul du placement (étape 3) | constaté |
| Ligne de fratrie plus large qu'un écran | une grande fratrie avec ses conjoints s'étale sur plus de 1 440 px | placement par blocs : chaque enfant garde la largeur de sa descendance | connu, chantier de placement global |
| Fratrie coupée par une famille voisine | une autre famille entre deux frères et sœurs | le frère ou la sœur d'un conjoint a des descendants : la réserve de fratrie ne couvre que sa rangée | en partie corrigé |

## Coût

Une vue avec sentiers demande plusieurs placements complets : un pour la vue, un par essai de lignée dans `keepTrails`, un pour la vue finale. Chacun peut refaire le calcul jusqu'à cinq fois pour le côté des belles-familles, et chaque passe recalcule aussi les X de `computeLayout` qui ne servent pas.

## Mesurer

`tools/layout-bench/README.md` : invariants, défauts sur le tracé, archétypes témoins et stabilité, sur des arbres fictifs et sur des arbres réels gardés en local.
