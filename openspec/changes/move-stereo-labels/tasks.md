# Tasks

PR 1 covers groups 1–4 (CIP labels). PR 2 covers groups 5–6 (enhanced-stereo labels) and closes #3672.

## 1. Model and operation (ketcher-core)

- [x] 1.1 Add `cipLabelOffset?` to `Atom` and `Bond`. Copy it in both constructors, so `clone()` and `AtomAdd`/`BondAdd` keep it. Verify: unit tests cover clone and construction from attributes, and the KET output shows no new field.
- [x] 1.2 Add the `StereoLabelMove` operation (`owner`, `id`, `kind`, `delta`; invertible; `isDummy` on zero delta; invalidates the owner). Register it in `OperationType` and the operations index. Verify: unit tests cover atom CIP and bond CIP moves, invert, dummy, and a missing owner.
- [x] 1.3 Add a unit test for move → delete atom → undo → undo: the offset is restored, then cleared. Do the same for a bond. Verify: both tests pass.

## 2. CIP label rendering and hit boxes (ketcher-core)

- [x] 2.1 In `ReAtom.show`, add the scaled `cipLabelOffset` after the default CIP placement, and record the drawn label box on the ReAtom. Verify: unit test shows the box shifts by the offset, and is unchanged with no offset.
- [x] 2.2 In `drawCIPLabel` / `ReBond.show`, apply `Bond.cipLabelOffset` and record the label box on the ReBond. Verify: same unit tests for bonds.

## 3. Drag in the Select tool (ketcher-react)

- [x] 3.1 Add the `stereoLabels` finder to `editor/shared/closest.ts`. It tests the recorded label boxes before atoms and bonds and returns `{ owner, id, kind }`. Verify: unit tests for a hit on an atom label, on a bond label, and a miss.
- [x] 3.2 Add `editor/tool/select/stereoLabelMoveTool.ts`:
  - Hover highlight and move cursor.
  - Preview on mousemove with no history.
  - One history step on mouseup, and none for a click.
  - Verify: unit tests for drag → one step, click → none, and hover highlight added and removed.
- [x] 3.3 Wire the helper into the Select tool through a subclass, `StereoLabelSelectTool extends SelectTool`, created by the select tool factory; `select.ts` is unchanged:
  - `mousedown`, `mousemove`, `mouseup` and `mouseleave` ask the helper first.
  - Add `cancel()`, which reverts the preview.
  - Add `mouseLeaveClientArea`, which commits the preview and clears state.
  - Verify: unit tests show a tool switch mid-drag leaves no move and no history step, undo mid-drag does not cut the redo stack, and leaving the canvas ends the drag. The existing select tests still pass.

## 4. PR 1 checks

- [x] 4.1 Run `npm run test:types`, lint, and `npm run test:unit` in `ketcher-core` and `ketcher-react`. Verify: all green against the saved baseline.
- [x] 4.2 Write the E2E test plan for `Stereochemistry/move-stereo-labels.spec.ts` from `.memory-bank/testing/e2e-test-plan-template.md`. Get user approval, then write the spec (`Chromium-popup/Features/3672-Moving-stereolabels.spec.ts`, per testing.md naming) for the CIP scenarios: drag atom label, drag bond label, undo/redo, Calculate CIP reset, moving the structure carries the label, and saved KET unchanged. Verify: the spec passes locally.
- [x] 4.3 Run `verify-ketcher` on glucose + `C/C=C/C`. Verify: screenshots show the labels moved, exported KET atom coordinates are unchanged, and there are no console errors.

## 5. Enhanced-stereo labels (PR 2)

- [x] 5.0 Add `stereoLabelOffset?` to `Atom` (copied in the constructor) and the `'enhanced'` kind to `StereoLabelMove`, which moves it; a bond has no enhanced label. Verify: unit tests for the enhanced move, clone, KET output, and delete-then-undo.
- [x] 5.1 In `ReAtom.show`, when `stereoLabelOffset` is set:
  - Keep the stereo line in the combined text block but do not paint it.
  - Draw the label as its own text element at that line's place plus the offset, without adding it to the visel extents.
  - Record its box.
  - Verify: unit test shows the query/AAM text and the CIP label positions are unchanged when the label is moved, and that rendering with no offset is unchanged.
- [x] 5.2 Extend the `stereoLabels` finder and the drag helper to `kind: 'enhanced'`, including a label that has never been moved (its box comes from the combined block's first line). Verify: unit tests for hitting and dragging an `or1` label.

## 6. PR 2 checks

- [x] 6.1 Run the same checks as 4.1. Verify: all green.
- [x] 6.2 Extend the E2E spec with the enhanced scenarios: drag an `or1` label, the CIP and query text don't move, and Calculate CIP resets it. Verify: passes locally, and the existing stereo screenshot specs are unchanged.
- [x] 6.3 Run `verify-ketcher` on the mixed AND/OR glucose scenario. Verify: evidence saved and referenced in the PR.

## Memory Bank (at archive)

- `.memory-bank/features/stereochemistry.md`:
  - Fold in the six ADDED requirements.
  - Add the _Moving stereo labels_ interaction to User interaction.
  - Add the limitations: positions are not saved, Indigo actions reset them, rotation does not rotate them.
- `.memory-bank/modules/rendering.md`: note that ReAtom and ReBond apply stereo label offsets and record label boxes for hit-testing.
- `.memory-bank/modules/editor-engine.md`: list the new select-tool sub-interaction and its cancel and leave handling.
- `.memory-bank/modules/operations-history.md`: add the `StereoLabelMove` operation.
- `.memory-bank/domain.md`: add the editor-only label offsets on Atom and Bond to the entity description, stating they are not part of any format.
- No change expected to `glossary.md`, `invariants.md`, `formats/`, or an ADR. Reconfirm against the diff at archive time.

## Workflow follow-up

- Archive with `openspec archive move-stereo-labels --skip-specs` after review, and fold the deltas by hand.
- Run `npx openspec validate --all --strict` and `npm run check:agent-docs`.
