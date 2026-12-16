# Proposal

## Why

Macromolecules mode silently drops all R-group information when a structure containing R-group atoms, definitions, or R-group attachment points is loaded or pasted: `MacromoleculesConverter` never reads `Struct.rgroups` / `Struct.rgroupAttachmentPoints`, and the macro atom model (`CoreAtom`) has no field for an atom's `rglabel`. An R1/R2 placeholder atom on the macro canvas today renders as the bare, un-numbered pseudoatom symbol `R#` with no indication of which R-group it belongs to, and the definition (brackets, occurrence, RestH, logic) and its attachment points are not rendered at all. Users working with Markush structures (query/template chemistry) cannot see or interact with this information once they switch to or paste into macromolecules mode, even though micromolecules mode fully supports it. GitHub issue #12216 tracks closing this gap as part of the broader "align macro UI to micro" effort.

## What Changes

- Render R-group atoms (`Atom.rglabel` / label `"R#"`) in macromolecules mode with their correct `R1`/`R2`/… text, and make them selectable, hoverable, and movable the same way any other macro atom is today.
- Render R-group definitions in macromolecules mode: the enclosing brackets, the `Rn=` label, the occurrence (`range`), the RestH flag, and the logic condition (`ifthen`) string — as a new macro drawing entity, rendered as a hover-only overlay that follows its member atoms whenever they are moved, matching both micromolecules mode's own bracket (hover-only there too) and the existing macro S-group bracket overlay precedent.
- Render R-group attachment points (type `primary` / `secondary`) in macromolecules mode as a new drawing entity and renderer, rendered as a hover-only overlay that follows its attached atom, applying the same canvas-wide numbering rule micromolecules mode already uses: a primary attachment point shows no number unless at least one secondary R-group attachment point exists anywhere on the canvas, in which case every R-group attachment point (primary and secondary) is numbered.
- Implement the same paste-merge behavior micromolecules mode already has for R-group definitions: pasting a definition for `Rn` when an `Rn` definition already exists on the macro canvas merges the pasted fragment(s) into the existing `Rn` (rather than creating a second `Rn`) and overwrites the existing definition's occurrence/RestH/logic-condition properties with the pasted ones.
- No KET/MOL format changes: this is read/model/render-side work in `ketcher-core`'s macro layer. The data is already round-tripped through the micro-struct bridge (see `rgroupToKet.ts` / `rgroupToStruct.ts`); only the macro-mode in-memory model and renderers are extended to use it.

## Capabilities

### New Capabilities

- `rgroup-atom-visualization`: R-group placeholder atoms (R1, R2, …) render with their correct label and are interactive (hover/select/move) in macromolecules mode, matching how micromolecules mode already renders them.
- `rgroup-definition-visualization`: R-group definitions — brackets, `Rn=` label, occurrence, RestH, and logic condition — render in macromolecules mode as a hover-only overlay that follows its member structure wherever it is moved.
- `rgroup-definition-paste-merge`: Pasting an R-group definition in macromolecules mode merges it into an existing same-numbered definition already on canvas instead of creating a duplicate, overwriting the existing definition's occurrence/RestH/logic-condition properties with the pasted values.
- `rgroup-attachment-point-visualization`: R-group attachment points (primary/secondary) render in macromolecules mode as a hover-only overlay that follows its attached atom, with primary attachment points shown unnumbered unless a secondary one exists anywhere on the canvas.

### Modified Capabilities

None. Macromolecules mode currently has no model, rendering, or paste-merge support for R-groups at all (confirmed: `MacromoleculesConverter` never reads `Struct.rgroups` or `Struct.rgroupAttachmentPoints`, and `CoreAtom` has no `rglabel`-equivalent field), so every requirement here is a net-new capability rather than a change to existing macro behavior.

## Impact

- **`packages/ketcher-core`** (all changes are confined to this package):
  - `domain/entities/CoreAtom.ts` — `AtomProperties` needs an R-group label field (mirroring how `atomList` was added for the analogous atom-list-in-macro-mode feature).
  - `application/editor/MacromoleculesConverter.ts` — `convertStructToDrawingEntities` is the single conversion chokepoint; it must start reading `Struct.rgroups` / `Struct.rgroupAttachmentPoints` and propagating `atom.rglabel`, instead of silently dropping them.
  - `domain/entities/DrawingEntitiesManager.ts` — gains factory/management methods for the new R-group-definition and R-group-attachment-point drawing entities (paralleling existing `addAtom`/`addMonomer`-style methods), plus the paste-merge logic for R-group definitions.
  - `application/render/renderers/` — `AtomRenderer.ts` gains R-group label formatting; two new renderer classes are needed for the R-group definition (brackets/label/occurrence/RestH/logic) and for the R-group attachment point, modeled on micromolecules mode's `ReRGroup` / `ReRGroupAttachmentPoint` but reimplemented for the D3 macro pipeline (the two pipelines do not share renderer code).
  - `application/editor/operations/` and `application/editor/actions/` — new macro-side operations/actions for adding, moving, and merging R-group definitions and attachment points, paralleling the existing micromolecules `rgroup`/`rgroupAttachmentPoint` operation families.
- No public API changes, no new dependencies, no KET/MOL serialization changes (display/interaction-only, same as the precedent `atom-list-visualization-macro` change).
- `packages/ketcher-react` / `packages/ketcher-macromolecules`: no changes expected unless the implementation needs new test ids or an exported type; to be confirmed during implementation.
