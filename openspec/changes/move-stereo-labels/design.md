# Design

## Context

How each label is drawn today:

- **Stereocenter CIP label**: `ReAtom.show` draws it along `bisectLargestSector`, past the atom's visel extents. Its position is recomputed on every render and stored nowhere. It has `pointer-events: none`.
- **Double-bond CIP label**: `drawCIPLabel` in `render/util.ts` draws it at the bond center.
- **Enhanced-stereo label** (`&n`/`orn`/`abs`): `ReAtom.show` draws it as the first line of one text block that also holds the query text and the AAM text. The block is placed along the same bisector, and its box is added to the visel extents. The CIP label's default place therefore depends on this block.
- **Precedent**: the fragment stereo flag (ABS/Mixed) can already be dragged:
  - Position on `Fragment.stereoFlagPosition`.
  - Undoable via the `EnhancedFlagMove` operation.
  - Hit-test in `findClosestEnhancedFlag` (`ketcher-react` `editor/shared/closest.ts`).
- **Calculate CIP**: `serverTransform('calculateCip')` serializes the struct to KET, sends it to Indigo, and loads the returned struct in place of the old one.
- **Undo of a delete**: `AtomAdd` and `BondAdd` rebuild the entity with `new Atom(attrs)` / `new Bond(attrs)`, and the constructors copy only known attributes. `Atom.clone` uses the same constructor.
- **Editor events**: `Editor.tool()`, `undo()` and `redo()` call `tool.cancel()` when the tool has it. `SelectTool` has none. A pointer leaving the canvas sends `mouseLeaveClientArea`.
- **Earlier attempt**: PR #12590 used this model for CIP labels and left three review blockers open: offset lost on delete and undo, no cancel, no leave handling. See proposal.md.

## Goals / Non-Goals

**Goals:**

- One drag mechanism for all three label kinds.
- A label that was never moved renders pixel-identical to today, so no existing screenshot changes.
- Fix the three blockers of #12590 by design, each covered by a test.

**Non-Goals:**

- Writing positions to any format.
- Rotating a moved label's offset when the structure is rotated or flipped.
- Leader lines to labels moved far away.
- Macromolecules mode.
- Moving the query or AAM text.

## Decisions

### 1. Store an offset from the default place, on the owning entity

Fields: `Atom.cipLabelOffset?`, `Atom.stereoLabelOffset?`, and `Bond.cipLabelOffset?`. Each is a `Vec2` in model units, added to the default place the renderer computes.

- **Why**: the label follows its owner with no extra code, because moving the atom recomputes the default and adds the same offset.
- **Alternative**: an absolute position, like `Fragment.stereoFlagPosition`. Rejected: every atom or bond move would then also need to move the label.

### 2. The offsets pass through the constructors, not through serializers

The `Atom` and `Bond` constructors copy the offsets from their attributes.

- **Delete and undo**: `AtomAdd` and `BondAdd` restore them, which fixes blocker 1.
- **Clone**: `clone()` copies them, so a pasted copy keeps its label layout.
- **Serializers**: KET, MOL, and the other serializers never write them.
- **Calculate CIP reset**: the struct Indigo returns has no offsets, so _Calculate CIP_ resets every label without reset code. Other Indigo actions do the same (see Risks).
- **Alternative**: #12590 kept the field runtime-only and excluded it from clone. That design is what lost the offset on undo.

### 3. One operation: `StereoLabelMove`

Data: `{ owner: 'atoms' | 'bonds', id, kind: 'cip' | 'enhanced', delta }`.

- It adds `delta` to the matching offset and invalidates the owner.
- `invert()` negates `delta`, and `isDummy()` is true when `delta` is zero.
- It is modelled on `EnhancedFlagMove`.
- **Alternative**: one operation per label kind. Rejected: they would be the same code three times.

### 4. A moved enhanced label leaves a hidden placeholder line

When `stereoLabelOffset` is set:

- The combined text block is still built with the stereo line, but that line is not painted.
- The label is drawn as its own text element at the placeholder line's place plus the offset.

The block keeps its size and place, so the query text, the AAM text, and the atom's CIP label stay exactly where they were, as the spec scenario requires. The separate element does not add to the visel extents.

- **Alternative**: split the stereo line out of the block for every atom. Rejected: it changes the default rendering and every stereo screenshot.
- **Alternative**: drag the whole block. Rejected: it would move the query and AAM text too.

### 5. The renderer keeps each label's box for hit-testing

`ReAtom` and `ReBond` record the drawn box of each stereo label they show (`{ kind, box }`, cleared on every redraw). A new `stereoLabels` finder in `closest.ts` tests the pointer against these boxes first.

- **Why**: inside a label's box, the label wins over the atom or bond under it. Hit-testing what is drawn matches what the user sees, so there's no geometry to duplicate.

### 6. A select-tool helper owns the drag

New `editor/tool/select/stereoLabelMoveTool.ts`. It is wired in by a subclass, `StereoLabelSelectTool extends SelectTool` (`stereoLabelSelectTool.ts`), which the select tool factory creates in place of `SelectTool`. The subclass asks the helper first on `mousedown`, `mousemove` (hover only while the button is up, so never during a select drag or lasso), and `mouseup`, and passes the event to `SelectTool` only when the helper did not take it. It also calls the helper on `mouseleave`, and adds `mouseLeaveClientArea` and `cancel()`.

- **Why a subclass**: `select.ts` stays as it is. Its handlers are far over Sonar's Cognitive Complexity limit, and a new branch inside them counts as a new issue on the PR. A subclass keeps `instanceof SelectTool` true, which the rotate handle checks; a plain wrapper object would break it.

- **Hover**: highlights the label box and sets the move cursor.
- **Drag**:
  - Each `mousemove` reverts the previous preview action and performs a new `StereoLabelMove` for the total delta, shown with `editor.update(action, true)`, which adds no history.
  - `mouseup` re-applies the final preview and adds it as one history step. A zero delta adds nothing.
- **`cancel()`** reverts the preview and clears the drag and hover state, which fixes blocker 2. It never commits, because `undo()` and `redo()` also call `cancel()`, and committing there would cut the redo stack.
- **`mouseLeaveClientArea`** ends the drag by committing what was previewed, then clears the state, which fixes blocker 3. A user who drags a label to the canvas edge keeps that move.
- **Why a helper**: `select.ts` is already large. Keeping the drag in its own file lets it be unit-tested without the whole select tool.

### 7. Delivery in two PRs

- **PR 1**: decisions 1–3, 5 and 6, plus CIP rendering, for atom and bond CIP labels. Refs #3672.
- **PR 2**: `Atom.stereoLabelOffset?` and the `'enhanced'` kind (decisions 1 and 3), decision 4, and enhanced-label hit-testing. Closes #3672.

Each PR stays under the 400-line review limit that sank #12590.

## Risks / Trade-offs

- **Other Indigo actions also reset positions**: Layout, Clean Up, Aromatize and others drop moved positions, not only _Calculate CIP_. → Listed as a limitation in the feature file. It matches how the fragment stereo flag already behaves on Layout.
- **A label overlapping an atom now captures the press**: a label drawn over an atom wins the press, so the atom can't be grabbed through it. → The label box is small, and the user can drag the label away first. This matches the ABS flag.
- **Pasted copies keep moved labels**: a copy keeps its moved label layout through clone. → Intended. A copy looks like its source.
- **Rotating the structure doesn't rotate the offset**: the offset stays in model axes when the structure rotates. → A non-goal for now. _Calculate CIP_ resets it.
- **Hidden placeholder line**: the transparent line stays in the DOM text. → The block's existing `data-testid` and text content are unchanged, so autotests that read it still pass.
