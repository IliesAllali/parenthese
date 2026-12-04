# Migrating hard-coded values

[Version française](MIGRATION.fr.md)

The CSS of Parenthèse still writes many colours, sizes and radii by hand. They move to tokens file by file, through small issues that a newcomer can take in under an hour. This page is the order in which those issues are opened.

## How an issue is made

- One file per issue, or two small files that belong together.
- Only the values whose token has **exactly** the same value: `node design-system/audit.mjs --replacements <file>` gives "use var(…)" and the token's value equals the value written. The screen does not change, so the review is short.
- Labels `design-system` and `good first issue`, and a link to [CONTRIBUTING.md](CONTRIBUTING.md).
- At most 15 of these issues are open at once. When one closes, the next file of the list below is opened.

## Wave 1, open

| Issue | File | Values |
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

Together they bring the counter from 349 colours, 216 font sizes and 154 radii to 332, 204 and 126.

## Wave 2, next

Files under `frontend/src/`, in this order. In December 2026 every other value of these files moved to its closest token; what is left for an issue is the values already equal to a token. The number is their count after that migration; count again with `--replacements` before opening the issue.

| File | Values |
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

## Wave 3, large files

These are too long for one issue of under an hour. Split each by section of the file (one rule group, one panel), a dozen values per issue. As in wave 2, only the values equal to a token are left.

| File | Values |
|---|---|
| `components/SearchSourcesPanel.css` | 28 |
| `components/ImmichAssetPicker.css` | 29 |
| `components/MediaViewer.css` | 61 |
| `components/SettingsPanels.css` | 106 |

## Already migrated

In December 2026 the values that were not equal to a token moved to the closest one, by four pull requests (#335 to #338): within 2 px of a step, or a colour of the same hue within ΔE 0.05 (Oklab). Drop shadows gave way to a 1 px border, contours to `--pz-ring-*` or an outline of the same width. Then the values further from any token were decided on a design board: places and routes became a terracotta pastille (#339, see [decisions/0007](decisions/0007-map-and-status-colours.md)), the other colours, transparencies and lengths took the token the board proposed (#340). The counter went from 349 colours, 216 font sizes, 154 radii and 62 shadows to 125, 102, 112 and 12.

## Decided, in the files of open issues

The board also decided values in the files of the wave 1 issues (#315, #319, #320, #321, #326, #328, #329). Those files are left to whoever takes the issue: each of these issues has an "Also decided" table with the extra lines. Positions (an offset under a bar, 50 % to centre), the colours people draw with and the logo of a sign-in provider stay as they are. A new value far from every token needs a [Design system proposal](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md).

## The canvas

The tree drawn on a canvas cannot read CSS variables. It imports the colours from `frontend/src/styles/tokens.js`, generated with `tokens.css`: `ctx.fillStyle = pz.ink`. A colour with transparency is written from its token with `withAlpha`, from the same file: `withAlpha(pz.ink, 0.08)`. The colour palette people draw with stays written in JavaScript.
