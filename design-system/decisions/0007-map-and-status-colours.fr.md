# 0007. Couleurs des cartes, des lieux et des alertes

[English version](0007-map-and-status-colours.md) · Décidé, décembre 2026

## Contexte

La palette, c'est le terracotta sur papier chaud. Quelques endroits de l'interface ont besoin d'autres teintes, et c'est voulu :

- les aperçus de carte et la visionneuse, où un lieu est vert et un trajet bleu ;
- les pastilles qui notent un résultat de recherche ;
- les badges et les cartes de l'écran de relecture (accepté, refusé, conflit).

Ces couleurs étaient écrites à la main. Les rapprocher du token le plus proche aurait changé les bleus et les verts en gris ou en terracotta : elles attendaient leurs propres tokens.

## Décision

De nouveaux tokens portent les couleurs telles qu'elles sont aujourd'hui à l'écran. Aucune teinte ne change.

| Token | Valeur | Usage |
|---|---|---|
| `--pz-place-line` | #3f6d55 | le tracé d'un lieu sur un aperçu de carte |
| `--pz-place-strong` | #2f5a46 | le point d'un lieu sur un aperçu de carte |
| `--pz-place-soft` | #4f7660 | le point d'un lieu dans la visionneuse, la grille d'un aperçu de lieu |
| `--pz-place-wash`, `--pz-place-wash-edge` | #edf8ee, #dbe9dc | le fond d'un aperçu de lieu |
| `--pz-route` | #37668f | un trajet, un lien pour ouvrir une carte (texte, AA sur le papier, la surface et le fond de trajet) |
| `--pz-route-strong` | #2f5a7e | le point d'un trajet, un lien de carte survolé |
| `--pz-route-soft` | #4076aa | un trajet tracé dans la visionneuse |
| `--pz-route-wash`, `--pz-route-wash-edge` | #edf5fc, #dbe9f8 | le fond d'un aperçu de trajet |
| `--pz-warning`, `--pz-warning-bg`, `--pz-warning-border` | #7a5600, #fff1d6, #ecd29a | un conflit à régler : texte à 5,95:1 sur son fond |
| `--pz-warning-mark`, `--pz-success-mark` | #e0b25a, #7fae74 | la pastille à côté d'un mot qui note un résultat ; jamais du texte |
| `--pz-success-border`, `--pz-success-border-soft` | #b9d8b2, #cfe3cb | une carte acceptée, un badge sur le fond de succès |
| `--pz-danger-border` | #f1c9c4 | une carte refusée, un badge de suppression, la zone de danger des paramètres |

Les variantes transparentes ne sont pas des tokens : elles s'écrivent à partir du token, `color-mix(in srgb, var(--pz-route) 24%, transparent)`, qui donne la même couleur que l'ancien `rgba()`.

## Hors de cette décision

Remplacée par la [décision 0008](0008-canvas-annotations-and-exceptions.fr.md).

- L'arbre dessiné sur le canvas (`frontend/src/components/galaxy/renderers.js`) dessine ses lieux et ses trajets avec ses propres valeurs, dont `--pz-place` (#2f6b4e). Il ne lit encore aucune variable CSS.
- Les couleurs qu'une personne choisit pour dessiner sur une photo (`annotations/`) et celles du logo d'un fournisseur de connexion sont du contenu et des marques, pas l'interface : elles restent telles quelles.

## Conséquences

`audit.mjs` ne dit plus « la même couleur » que pour un token de la même teinte et de la même opacité. Pour une couleur sans token de sa teinte, il le dit au lieu de proposer un terracotta.
