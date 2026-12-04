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

Fichiers sous `frontend/src/`, dans cet ordre. Le nombre est celui des remplacements exacts en décembre 2026 ; recomptez avec `--replacements` avant d'ouvrir l'issue.

| Fichier | Valeurs |
|---|---|
| `components/GeoMediaThumbnail.css` | 1 |
| `index.css` | 2 |
| `components/navbar/AvatarMenu.css` | 3 |
| `components/annotations/TextInputOverlay.css`, `components/annotations/DrawingOptions.css` | 8 |
| `components/annotations/StickerPicker.css` | 10 |
| `components/ImmichFacePanel.css` | 11 |
| `components/MediaManagerPanel.css` | 12 |
| `components/annotations/AnnotationToolbar.css` | 13 |
| `components/navbar/NavMenu.css` | 14 |
| `components/annotations/TextOptions.css` | 18 |
| `components/MomentSheet.css` | 20 |
| `components/FamilyOnboarding.css` | 21 |
| `components/Galaxy.css` | 21 |
| `components/AddPersonPanel.css` | 24 |
| `components/MediaPeople.css` | 24 |
| `components/navbar/ContextualNavbar.css` | 25 |

## Vague 3, les gros fichiers

Ils sont trop longs pour une issue de moins d'une heure. Découpez chacun par partie du fichier (un groupe de règles, un panneau), une douzaine de valeurs par issue.

| Fichier | Valeurs |
|---|---|
| `components/SearchSourcesPanel.css` | 30 |
| `components/ImmichAssetPicker.css` | 41 |
| `components/MediaViewer.css` | 71 |
| `components/SettingsPanels.css` | 119 |

## Ce qui attend une décision

Les autres valeurs en dur (environ 750 dans le CSS) n'ont pas de token de valeur exactement égale. `--replacements` dit pour elles « closest token » ou « no token of this hue yet ». Les remplacer change l'écran, un peu ou plus, ce ne sont donc pas des premières issues : chaque groupe demande d'abord une décision de direction artistique, dans une [Design system proposal](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md).

## Hors du champ

L'arbre dessiné sur un canvas (`components/galaxy/renderers.js`) et les autres couleurs posées en JavaScript sont comptés par le cliquet mais n'entrent pas dans ces issues : un canvas ne lit pas directement les variables CSS, et ses couleurs font partie du dessin de l'arbre.
