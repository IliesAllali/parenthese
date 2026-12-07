# 0007. Colours of maps, places and warnings

[Version française](0007-map-and-status-colours.fr.md) · Decided, December 2026

## Context

The palette is terracotta on warm paper. A few parts of the interface need other hues on purpose:

- map previews and the map viewer, where a place is green and a route is blue;
- the dots that rate a search result;
- the badges and cards of the review screen (approved, rejected, conflict).

These colours were written by hand. Matching them to the nearest token would have turned blues and greens into greys or terracotta, so they waited for tokens of their own.

## Decision

New tokens carry the colours as they are on screen today. No hue changes.

| Token | Value | Use |
|---|---|---|
| `--pz-place-line` | #3f6d55 | the line of a place on a map preview |
| `--pz-place-strong` | #2f5a46 | the point of a place on a map preview |
| `--pz-place-soft` | #4f7660 | a place point in the map viewer, the grid of a place preview |
| `--pz-place-wash`, `--pz-place-wash-edge` | #edf8ee, #dbe9dc | background of a place preview |
| `--pz-route` | #37668f | a route, a link to open a map (text, AA on the paper, the surface and the route wash) |
| `--pz-route-strong` | #2f5a7e | the point of a route, a map link hovered |
| `--pz-route-soft` | #4076aa | a route traced in the map viewer |
| `--pz-route-wash`, `--pz-route-wash-edge` | #edf5fc, #dbe9f8 | background of a route preview |
| `--pz-warning`, `--pz-warning-bg`, `--pz-warning-border` | #7a5600, #fff1d6, #ecd29a | a conflict to settle: text 5.95:1 on its background |
| `--pz-warning-mark`, `--pz-success-mark` | #e0b25a, #7fae74 | the dot next to a word that rates a result; never text |
| `--pz-success-border`, `--pz-success-border-soft` | #b9d8b2, #cfe3cb | an approved card, a badge on the success background |
| `--pz-danger-border` | #f1c9c4 | a rejected card, a delete badge, the danger zone of the settings |

Translucent variants are not tokens: they are written from the token, `color-mix(in srgb, var(--pz-route) 24%, transparent)`, which gives the same colour as the former `rgba()`.

## Not covered

Replaced by [decision 0008](0008-canvas-annotations-and-exceptions.md).

- The tree drawn on the canvas (`frontend/src/components/galaxy/renderers.js`) draws its places and routes with its own values, including `--pz-place` (#2f6b4e). It reads no CSS variable yet.
- The colours a person picks to draw on a photo (`annotations/`) and the colours of a sign-in provider's logo are content and brands, not the interface: they stay as they are.

## Consequences

`audit.mjs` now says "the same colour" only for a token of the same hue and the same opacity. For a colour with no token of its hue, it says so instead of offering a terracotta.
