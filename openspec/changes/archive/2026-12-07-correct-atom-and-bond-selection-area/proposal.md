## Why

[Issue #10490](https://github.com/epam/ketcher/issues/10490) (UX improvement, user feedback): when bonds are selected but an atom they connect is not, that atom is hard to notice, especially at small zoom levels.

Today, in molecules mode, the highlight of a selected bond is a capsule whose rounded ends reach past the bond's end points, over the neighbouring atom. An atom's own selection highlight is a circle (or a rounded rectangle around its label) of the same green. A selected bond therefore paints an atom-like green disc on every atom it touches, and the user cannot tell which atoms are really selected. The issue's mockups show the target: the bond highlight stops at the bond's end points, and a rounded end appears only at atoms that are selected.

## What Changes

- The highlight of a selected bond ends at the bond's end points. It no longer extends over the atom at either end, so an atom that is not selected stays visible and looks unselected.
- At a selected atom, the rounded end of the highlight comes from the atom's own highlight, as the mockup shows.
- The hover highlight of a bond takes the same shape, so hovering a bond does not make its atoms look hovered.
- Which item a click or hover targets does not change. The bond's clickable area stays as it is today.
- The right-click colour highlight and the RNA preset highlight outline keep their current shape (the mockups do not cover them).
- The band is about half as wide as before (about a quarter of the bond length), an unlabelled atom's circle shrinks with it, and a selected atom or bond gets a thin darker-green outline, as in the mockup. The click area of a bond keeps its width.
- Macromolecules mode is not affected.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `selection`: adds requirements for what the selection and hover highlight of a bond looks like next to selected and unselected atoms. Folds into `.memory-bank/features/selection.md` when archived.

## Impact

- `ketcher-core`, molecules-mode rendering of the bond selection and hover plates (`restruct/rebond.ts`), and its unit tests.
- `ketcher-react` hit-testing (`editor/shared/closest.ts`) must keep behaving as today. It reads the same bond contour, so the drawn contour and the hit area are separated.
- Playwright E2E screenshots that include a selected bond or a hovered bond change. Their baselines are updated after the PR is open, as `SNAPSHOTS.md` says.
- No change to KET or MOL output, public API, or settings.
