# Proposal

## Why

Stereo labels are placed automatically and cannot be moved, so on crowded structures they overlap bonds, atom labels, and each other. In a glucose ring with mixed AND/OR groups, two `(S)` labels draw on top of each other and `&1 &1` crowds a bond. Users asked to drag these labels aside (#3672). A first attempt (#12590) was closed unmerged: it covered CIP labels only and left three review blockers open (a moved label lost after delete and undo, a drag left half-applied on a tool switch, a drag stuck to the pointer after leaving the canvas).

## What Changes

- With the Select tool, the user can drag a stereo label to a new place: a CIP label of a stereocenter (`(R)`, `(S)`, `(r)`, `(s)`), a CIP label of a double bond (`(E)`, `(Z)`), or an enhanced-stereo label of a stereocenter (`&n`, `orn`, `abs`).
- Dragging a label moves only that label. Its atom or bond does not move and is not selected. A label that has not been moved is drawn exactly as today.
- A moved label keeps its place relative to its atom or bond, so it follows when the structure is moved.
- One drag is one undo step. Undo and redo move the label back and forth. Deleting the atom or bond and undoing the deletion restores the moved position.
- _Calculate CIP_ puts every moved label back at its default position.
- Moved positions belong to the open editor only. They are not written to KET, MOL, or any other format, and they are lost on reload.
- A drag that is interrupted (tool switch, undo, redo, or the pointer leaving the canvas) never leaves a half-applied move.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `stereochemistry`: adds the requirement that stereo labels can be moved by dragging, with undo, reset on _Calculate CIP_, and no persistence. The existing requirement for assigning CIP labels is unchanged.

## Impact

- `ketcher-core`:
  - Atom and Bond entities get optional label offsets that exist only in the editor.
  - New invertible operation that moves a stereo label.
  - Atom and bond rendering applies the offsets. An enhanced-stereo label that has been moved is drawn apart from the query and AAM text that shares its text block today.
- `ketcher-react`:
  - Select tool: label hit-testing, a hover cursor, drag with preview, one history step per drag, and cancel and leave handling.
- No change to file formats, the public `Ketcher` API, or settings. Other Indigo actions that replace the structure (Layout, Clean Up, Aromatize, …) also drop moved positions.
- Molecules mode only.
