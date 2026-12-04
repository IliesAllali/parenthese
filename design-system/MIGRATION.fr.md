# Migrer les valeurs en dur

[English version](MIGRATION.md)

Le CSS de Parenthèse écrit encore beaucoup de couleurs, de tailles et de rayons à la main. Ils passent aux tokens fichier par fichier, par petites issues qu'une personne nouvelle peut prendre en moins d'une heure. Cette page donne l'ordre dans lequel ces issues sont ouvertes.

## Comment une issue est faite

- Un fichier par issue, ou deux petits fichiers qui vont ensemble.
- Seulement les valeurs dont le token a **exactement** la même valeur : `node design-system/audit.mjs --replacements <fichier>` donne « use var(…) » et la valeur du token est celle qui est écrite. L'écran ne change pas, la relecture est donc courte.
- Étiquettes `design-system` et `good first issue`, et un lien vers [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md).
- Au plus 15 de ces issues ouvertes à la fois. Quand l'une se ferme, on ouvre le fichier suivant de la liste ci-dessous.

## Vague 1, ouverte

| Issue | Fichier | Valeurs |
|---|---|---|
| [#315](https://github.com/IliesAllali/parenthese/issues/315) | `components/VideoThumb.css` | 3 |
| [#316](https://github.com/IliesAllali/parenthese/issues/316) | `components/EditConfirmModal.css`, `components/ContributionSessionModal.css` | 6 |
| [#317](https://github.com/IliesAllali/parenthese/issues/317) | `components/Skeleton.css` | 5 |
| [#318](https://github.com/IliesAllali/parenthese/issues/318) | `components/EditModeOverlay.css` | 5 |
| [#319](https://github.com/IliesAllali/parenthese/issues/319) | `App.css` | 6 |
| [#320](https://github.com/IliesAllali/parenthese/issues/320) | `components/PortraitCropModal.css` | 6 |
| [#321](https://github.com/IliesAllali/parenthese/issues/321) | `components/DraftRestoreBanner.css` | 7 |
| [#322](https://github.com/IliesAllali/parenthese/issues/322) | `components/ProvisionalNotice.css` | 7 |
| [#323](https://github.com/IliesAllali/parenthese/issues/323) | `components/ProposalCard.css` | 9 |
| [#324](https://github.com/IliesAllali/parenthese/issues/324) | `components/search/ExpandableSearch.css` | 10 |
| [#325](https://github.com/IliesAllali/parenthese/issues/325) | `components/TreeCreationWizard.css` | 10 |
| [#326](https://github.com/IliesAllali/parenthese/issues/326) | `components/annotations/SizeOptions.css` | 10 |
| [#327](https://github.com/IliesAllali/parenthese/issues/327) | `components/PhotoStartPanel.css` | 12 |
| [#328](https://github.com/IliesAllali/parenthese/issues/328) | `components/search/SearchResultsDropdown.css` | 13 |
| [#329](https://github.com/IliesAllali/parenthese/issues/329) | `components/ZoomControl.css` | 13 |

Ensemble, elles font passer le compteur de 349 couleurs, 216 tailles de texte et 154 rayons à 332, 204 et 126.

## Vague 2, la suivante

Fichiers sous `frontend/src/`, dans cet ordre. En décembre 2026, toutes les autres valeurs de ces fichiers sont passées au token le plus proche ; il reste pour une issue les valeurs déjà égales à un token. Le nombre est leur compte après cette migration ; recomptez avec `--replacements` avant d'ouvrir l'issue.

| Fichier | Valeurs |
|---|---|
| `index.css` | 2 |
| `components/navbar/AvatarMenu.css` | 3 |
| `components/annotations/TextInputOverlay.css`, `components/annotations/DrawingOptions.css` | 8 |
| `components/ImmichFacePanel.css` | 6 |
| `components/navbar/NavMenu.css` | 9 |
| `components/annotations/StickerPicker.css` | 10 |
| `components/MediaManagerPanel.css` | 11 |
| `components/annotations/AnnotationToolbar.css` | 12 |
| `components/FamilyOnboarding.css` | 15 |
| `components/annotations/TextOptions.css` | 17 |
| `components/AddPersonPanel.css` | 18 |
| `components/MomentSheet.css` | 19 |
| `components/Galaxy.css` | 19 |
| `components/MediaPeople.css` | 22 |
| `components/navbar/ContextualNavbar.css` | 24 |

## Vague 3, les gros fichiers

Trop longs pour une issue de moins d'une heure. Découpez chacun par section du fichier (un groupe de règles, un panneau), une douzaine de valeurs par issue. Comme pour la vague 2, il ne reste que les valeurs égales à un token.

| Fichier | Valeurs |
|---|---|
| `components/SearchSourcesPanel.css` | 28 |
| `components/ImmichAssetPicker.css` | 29 |
| `components/MediaViewer.css` | 61 |
| `components/SettingsPanels.css` | 106 |

## Déjà migré

En décembre 2026, les valeurs qui n'étaient pas égales à un token sont passées au plus proche, en quatre pull requests (#335 à #338) : à 2 px ou moins d'un pas, ou une couleur de même teinte à ΔE 0,05 ou moins (Oklab). Les ombres portées ont laissé la place à une bordure de 1 px, les contours à `--pz-ring-*` ou à un `outline` de même largeur. Puis les valeurs plus loin de tout token ont été tranchées sur une planche : les lieux et les trajets sont devenus une pastille terracotta (#339, voir [decisions/0007](decisions/0007-map-and-status-colours.fr.md)), les autres couleurs, transparences et longueurs ont pris le token que proposait la planche (#340). Le compteur est passé de 349 couleurs, 216 tailles de texte, 154 rayons et 62 ombres à 125, 102, 112 et 12.

## Tranché, dans les fichiers des issues ouvertes

La planche a aussi tranché des valeurs dans les fichiers des issues de la vague 1 (#315, #319, #320, #321, #326, #328, #329). Ces fichiers restent à qui prend l'issue : chacune de ces issues a un tableau « Also decided » avec les lignes en plus. Les positions (un décalage sous une barre, 50 % pour centrer), les couleurs avec lesquelles on dessine et le logo d'un fournisseur de connexion restent tels quels. Une nouvelle valeur loin de tout token demande une [proposition Design system](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md).

## Le canevas

L'arbre dessiné sur un canevas ne lit pas les variables CSS. Il importe les couleurs de `frontend/src/styles/tokens.js`, généré avec `tokens.css` : `ctx.fillStyle = pz.ink`. Une couleur avec transparence s'écrit à partir de son token avec `withAlpha`, du même fichier : `withAlpha(pz.ink, 0.08)`. La palette dans laquelle on dessine reste écrite en JavaScript.
