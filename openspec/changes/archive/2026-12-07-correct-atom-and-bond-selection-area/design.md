# Design

## Context

Molecules mode draws with Raphael. Each atom and bond has a selection plate and a hover plate, drawn on the `selectionPlate` and `hovering` layers, below the atoms and bonds (`restruct/restruct.ts`, `restruct/generalEnumTypes.ts`).

- **Bond plate** (`restruct/rebond.ts`, `getSelectionPoints` and `getSelectionContour`): an eight-point contour built from the two half-bond points. The straight sides sit at `bondSpacing + bondThickness + 0.5 (+ 2)` from the bond line. The ends are Bezier curves whose control points lie `addStart` / `addEnd` beyond the end points, so the end is a half-disc about that wide that reaches past the end point. See `docs/data/hover_selection_3.png` and `hover_selection_exp.png`.
- **Atom plate** (`restruct/reatom.ts`, `getSelectionContour`): a circle of radius `atomSelectionPlateRadius` for an atom without a label, a rounded rectangle around the label otherwise. It does not depend on the atom's bonds.
- The same bond contour is used as the bond's hit area in `ketcher-react/src/script/editor/shared/closest.ts` (`findClosestBond`), by the right-click colour highlight and by the highlight outline of an RNA preset (`restruct.ts`, with `isHighlight = true`).
- A selection plate is built when it is missing, then shown and hidden (`showItemSelection`). It is rebuilt only when its own item is redrawn, not when a neighbouring item changes its selection state.

## Goals / Non-Goals

**Goals:**

- The bond plate no longer reaches past the bond's end points.
- The result is the same whatever the selection state of the end atoms, so no plate needs to be redrawn when an atom is selected or unselected.
- The clickable area of a bond does not change.

**Non-Goals:**

- Macromolecules mode (D3 renderers) is not touched.
- The colour highlight and the RNA preset highlight outline keep their shape.
- The hover colours and the colour highlight stay as they are.
- No new SVG library. The plates stay Raphael paths.

## Decisions

**1. Trim the ends of the drawn plate; do not read the neighbour atoms' selection state.**
The plate always ends at the bond's end points. The rounded end at a selected atom then comes from that atom's own plate, which is a circle or a rounded rectangle and already overlaps the bond end. This matches the mockups (rounded lobes only at selected atoms) and needs no redraw when an atom is selected.
Alternative: make the bond plate keep or drop its rounded end according to whether each atom is selected. Rejected: a plate is built when missing and then shown or hidden, so every change of an atom's selection would have to rebuild its bonds' plates, and a lasso or marquee changes many atoms at once.

**2. Separate the drawn contour from the hit area.**
`getSelectionPoints(render, isHighlight)` keeps its result and stays the hit area and the highlight contour. The contour code is extracted into a private function with a parameter that trims the ends. `getSelectionContour` takes the trimmed version for the selection plate and the hover plate only.
Alternative: trim `getSelectionPoints` for every use. Rejected: it would shrink the clickable area of the bond next to each atom, and the ketcher-react hit tests and `Bond.test.ts` read it.

**3. Trim at the half-bond end point.**
The half-bond points already stop at the label's edge for a labelled atom and sit at the atom position for an unlabelled one. Trimming there gives the right result for both, without new geometry for labels. The drawn plate stops a tenth of the half-bond length short of the end point (the hit area keeps its 2-unit inset), so the plates of two bonds that share an unselected atom leave a gap of about a fifth of the bond length, as the mockup shows (one constant, measured from the images, to be confirmed by the design owners). Stereo bonds use the same rule on their own (wedge) contour. On a short span (for example between two wide labels) both caps are made shallower, so the plate still fits inside the bond.

**4. Apply the new shape to hover too.**
The selection and hover plate share one contour today, and the issue asks for a change to how atoms and bonds are "hovered and highlighted". A hover plate that still covered the atom would contradict the selection plate under it.

**5. Match the mockup's band width and outline.**
Measured on the mockup, the old band is about 0.5 and the new band about 0.27 of the bond length, and a selected atom's lobe is about 1.6 times the band width. The drawn bond plate is therefore half as wide as the hit area (one constant), the circle of an unlabelled atom is scaled to 0.65 of its hit radius (one constant), and the selection plate of an atom or a bond gets a thin darker-green outline. The outline is set on these two plates only, because the selection style is shared with arrows, pluses, S-groups and other objects that keep the flat style. The sizes are measured from the images and still need the design owners' confirmation. Labelled atoms keep their rounded rectangle.
The outline is a second, wider shape under the fill, in its own layer below the selection plates, so every outline lies under every fill and only the outer edge of the joined highlight shows. Alternative: one path that unites all plates. Rejected: it needs a path boolean library and a redraw of the union on every selection change.

## Risks / Trade-offs

- [Hard-to-see gap or notch where a bond plate meets a selected atom's plate] → Check circle, rounded rectangle, stereo and double-bond cases in the verify step, at 100%, 50% and about 30% zoom.
- [Many Playwright screenshots include a selected or hovered bond] → Update the baselines after the PR is open, as `SNAPSHOTS.md` says, and review each diff against the mockup.
- [A bond selected on its own looks shorter than before] → Intended. The mockup shows the same.
- [Hover plate has an outline stroke, so a trimmed end shows a flat outlined edge] → Check in the verify step. If it looks wrong, give the trimmed end a small radius instead of a flat edge.
