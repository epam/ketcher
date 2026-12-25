# E2E Test Plan — #3672 Moving stereolabels (PR 1: CIP labels)

Living document. Written before any spec code; update it as phases run.

## 1. Feature summary

In the Molecules editor, the user can drag a CIP stereo label, `(R)/(S)` on an atom or `(E)/(Z)` on a bond, with the Select tool. Only the label moves: the atom or bond under it stays put. A drag is one undo step. **Calculate CIP** puts every label back at its default place. Label positions are kept only for the editor session: they are not written to any file, so a saved and reopened structure shows default positions. PR 2 adds the enhanced-stereo labels `&n`/`orn` and is out of scope here.

| # | Requirement / scenario | Source |
|---|---|---|
| R1 | Dragging an atom CIP label moves the label, not the atom | issue, spec "Moving stereo labels" |
| R2 | Dragging a bond CIP label moves the label, not the bond | issue, spec |
| R3 | A label drag is one undo step; redo re-applies it | testing.md "Expectations for New Features" |
| R4 | **Calculate CIP** returns moved labels to their default position | issue |
| R5 | A moved label follows its owner when the structure moves | spec "Moved stereo label follows its owner" |
| R6 | Saved KET is unchanged by label moves (positions not saved) | user decision, spec "not saved" |
| R7 | Reopening the saved structure shows labels at default | spec "not saved" |
| R8 (negative) | A press on an atom or bond outside any label still moves the atom/bond as before | regression guard |
| R9 | A moved label keeps its place through Molecules → Macromolecules → Molecules | testing.md mode switching; found in the spike |

Out of scope: `&n`/`orn` labels (PR 2). Tool switch during a drag, undo during a drag, and the pointer leaving the canvas: these are unit-tested (`select.test.ts`), and a Playwright mouse cannot switch tools mid-drag reliably. Remote mode.

## 2. Verified facts from the codebase

- **Calculate CIP**: `IndigoFunctionsToolbar(page).calculateCIP()` exists (`tests/pages/molecules/IndigoFunctionsToolbar.ts`).
- **Atoms**: `getAtomLocator(page, { atomId })` matches `data-testid="atom"` + `data-atom-id`; bonds have `data-testid="bond"` + `data-bondid`. Their bounding boxes give "did not move" checks.
- **Drag**: `dragTo(page, locator, { x, y })` in `tests/utils/clicks` hovers the element, presses, moves and releases inside `waitForRender`.
- **KET**: `getKet(page)` (`tests/utils/formats/formats.ts`) reads the structure through the API.
- **CIP labels have no test id.** They are SVG `<text>` such as `(S)` with no `data-*`. Glucose has two `(S)` and two `(R)` labels, so a text locator can't tell them apart. → §4.
- **Existing coverage**: `Indigo-Tools/Calculate-CIP-Tool/calculate-cip-tool.spec.ts` checks CIP calculation with screenshots. Nothing drags labels: this suite is net-new.
- **Fixture input**: a KET with `"cip"` on atoms and bonds renders labels without running Calculate CIP. Shown by the verify-ketcher export of glucose + 2-butene after Calculate CIP (`.verify-ketcher/evidence/20261216-154531/move-cip-labels/before.ket`).

## 3. Where the tests live

`ketcher-autotests/tests/specs/Chromium-popup/Features/3672-Moving-stereolabels.spec.ts` (project `chromium-popup`, Molecules mode). This replaces the `Stereochemistry/move-stereo-labels.spec.ts` name in tasks.md, which did not follow testing.md naming. PR 2 adds the `&`/`or` cases to the same file.

| File | Requirements | Mode |
|---|---|---|
| `3672-Moving-stereolabels.spec.ts` | R1–R8 | Molecules |

## 4. Test infrastructure changes

1. **Source change (proposed): test ids on CIP labels.** In `ReAtom.show` and `drawCIPLabel`, set `data-testid="cip-label"` plus `data-atom-id` or `data-bond-id` on the label text node. This follows `ReBond.addTestIds`. About 10 source lines, and no rendering change.
   - **Fallback** if rejected: locate by text inside the canvas (`(E)` is unique; pick the `(S)` atoms by their bounding box nearest an atom). This is fragile, so it's the second choice.
2. **Locator helper**: `getCipLabelLocator(page, { atomId } | { bondId })` in `tests/utils/canvas/`, next to `getAtomLocator`, built on the test id above.
3. No new drag primitive: `dragTo` covers it, and the spike (Phase 0) confirms that one pointer move is enough for the drag to register.

## 5. Test cases

Conventions:
- **Pattern A** (shared page, `initMoleculesCanvas`). Undo/redo checks look at label position, not stack depth, so the history entries the shared page leaves behind don't matter.
- **Comment block**: `Test task:` issue link, `Description:`, numbered `Scenario:`, and `Version` (see Q1).
- Coordinates and drag offsets are inline numbers.
- Setup for every case: open the fixture as a new project.

| Test | Steps | Assert |
|---|---|---|
| Case 1 - Atom CIP label can be dragged without moving its atom (R1) | Read the bounding boxes of the label and its atom; `dragTo` the label 60 px left and 60 px down | Label box moved by about (−60, +60), within 2 px; atom box unchanged |
| Case 2 - Bond CIP label can be dragged without moving its bond (R2) | Same, on the `(E)` label of 2-butene, 50 px up | Label box moved by about (0, −50); bond box unchanged |
| Case 3 - Undo and redo of a label move (R3) | Drag the `(S)` label; undo; redo (`CommonTopLeftToolbar` undo/redo) | After undo, label box back at start; after redo, at the moved place |
| Case 4 - Calculate CIP resets moved labels (R4) | Drag the atom and bond labels; `calculateCIP()` | Both label boxes back at their pre-drag positions, within 2 px |
| Case 5 - A moved label follows its structure (R5) | Drag the `(S)` label; select all; drag the structure 40 px right | Label delta equals the atom delta (40, 0) |
| Case 6 - Saved KET does not change when labels move (R6) | `getKet` before; drag both labels; `getKet` after | Strings equal |
| Case 7 - Reopened structure shows labels at default (R7) | Drag a label; open the KET from Case 6 as a new project | Label box at its default position |
| Case 8 - Dragging an atom still moves the atom (R8) | `dragTo` ring atom 10 15 px into the ring | Atom box moved by (15, −15) |
| Case 9 - A moved label keeps its place after switching to Macromolecules and back | Drag the `(S)` label; Molecules → Macromolecules → Molecules | Label box unchanged by the switch |

## 6. Verification strategy

1. **Primary: bounding-box deltas** of the label and atom/bond locators (numeric and deterministic).
2. **KET string equality** for R6.
3. No screenshots. The suite stays structural, so no Docker snapshot generation is needed.

## 7. Test data

- `tests/test-data/KET/Chromium-popup/3672-Moving-stereolabels/glucose-and-2-butene-with-cip.ket`: glucose + (E)-2-butene with `cip` already set. Taken from the verify-ketcher export above. Used by every case.

## 8. Implementation order

0. **Spike**: a throwaway spec that loads the fixture, drags one label with `dragTo` and reads its box. It confirms the drag registers headless and the box moves. Delete it after.
1. Source change (§4.1) plus unit-test update. Locator helper (§4.2).
2. Fixture.
3. Spec Cases 1–8. Run them locally against `npm run build && npm run serve`, and fix before moving on.
4. No snapshot generation (no screenshots).

Record results per phase here.

### Results (2026-12-16)

- **Phase 0 (spike)**: passed. Label ids: `(R)` atoms 2, 6; `(S)` atoms 8, 10; `(E)` bond 13. One `dragTo` moved the label by exactly (−60, +60) with the atom box unchanged. The moved label survived a mode switch. The spike spec was deleted.
- **Phase 1**: `data-testid="cip-label"` + `data-atom-id`/`data-bond-id` set in `ReAtom.show` / `ReBond.show` through `setCipLabelTestIds` (`render/util.ts`); unit test added. Helpers `getCipLabelLocator` and `dragCipLabel` in `tests/utils/canvas/cipLabels/`.
- **Phase 2**: fixture added.
- **Phase 3**: 9/9 passed against the production build (`npm run serve:standalone`, `DOCKER=false`), 27/27 with `--repeat-each=3`. Autotests `tsc`, `eslint .` and Prettier are clean.

### Findings that changed the plan

- Case 8 no longer asserts that the label keeps its offset: a label that was never moved is redrawn at the new default spot when its atom moves, so its delta is not the atom's delta.
- Case 9 / R9 added: the spike showed a moved label survives the mode switch.

## 9. Rules & constraints

- `chromium-popup` project. Imports from `@fixtures` and the aliases.
- `getByTestId` only inside page objects and helpers; no raw locators in the spec.
- No `waitForTimeout`. Use `dragTo` and `waitForRender`.
- One behaviour per test.
- Standard comment block.
- Inline coordinates.
- Values local to each test (no module-level constants).
- The memory bank is updated at archive, not in this PR's spec work.

## 10. Open questions / risks

| # | Question | Mitigation |
|---|---|---|
| Q1 | `Version` line: #3672 has no milestone | **Resolved**: the user chose `3.23.0` |
| Q2 | Is the source test-id change acceptable in PR 1? | **Resolved**: approved by the user; added in Phase 1 |
| Q3 | Does switching Molecules → Macromolecules → Molecules keep moved labels? | **Resolved in Phase 0**: yes; covered by Case 9 |
| Q4 | Does the atom-CIP text's `pointer-events: none` stop `hover({ force: true })` from landing on the label? | **Resolved in Phase 0**: no; the drag registers |

## 11. Items to fix after manual verification

- none yet

## 12. PR 2: enhanced-stereo labels (`&n`/`orn`)

Added to the same spec file. Approved by the user on 2026-12-17.

| # | Requirement / scenario | Source |
|---|---|---|
| R10 | Dragging an enhanced-stereo label moves the label, not the atom | spec "Dragging an enhanced-stereo label" |
| R11 | The atom's CIP label stays where it was | spec "Dragging an enhanced-stereo label" |
| R12 | **Calculate CIP** returns a moved enhanced-stereo label to its default place | issue |
| R13 | Saved KET is unchanged by an enhanced-stereo label move | user decision, spec "not saved" |

Out of scope: undo and redo (the same operation as Case 3, unit-tested for `kind: 'enhanced'`); atom-mapping and query text staying put (unit-tested in `cipLabelBox.test.ts`). The "existing stereo screenshot specs are unchanged" check in tasks 6.2 is left to CI: baselines are Linux-only, and the only change to an unmoved label is an invisible rectangle.

### Infrastructure

- **Test id**: the renderer sets `data-testid="stereo-label"` and `data-atom-id` on the visible label: the annotation block's first `<tspan>` when not moved, the label's own `<text>` once moved.
- **Helpers** in `tests/utils/canvas/stereoLabels/`: `getEnhancedStereoLabelLocator(page, { atomId })` (visible only) and `dragEnhancedStereoLabel(page, { atomId }, shift)`, like `cipLabels/`.
- **Fixture**: `tests/test-data/KET/Chromium-popup/3672-Moving-stereolabels/glucose-and-2-butene-with-cip-and-stereo-groups.ket`, the PR 1 fixture plus stereo groups (`or1` on one stereocenter, `&1` on two, atom 8 showing both `(S)` and `&1`). Exported from the app with `verify-ketcher`.

### Test cases

| Test | Steps | Assert |
|---|---|---|
| Case 10 - Enhanced-stereo label can be dragged without moving its atom (R10) | Drag `&1` of atom 8 by (−60, +60) | Label box moved by that much, within 2 px; atom box unchanged |
| Case 11 - Moving an enhanced-stereo label keeps the CIP label in place (R11) | Drag `&1` of atom 8 | `(S)` label box of atom 8 unchanged |
| Case 12 - Calculate CIP returns a moved enhanced-stereo label to its default place (R12) | Drag `&1` of atom 8; `calculateCIP()` | Label box back at its default place |
| Case 13 - Moving an enhanced-stereo label does not change the saved KET (R13) | `getKet` before and after the drag | Strings equal |

### Implementation order

0. **Spike**: a throwaway spec drags the `<tspan>` label headless and checks that Calculate CIP keeps the stereo groups. Delete it after.
1. Fixture, then helpers.
2. Cases 10–13 against the production build, also with `--repeat-each=3`.

### Results (2026-12-17)

- **Phase 0 (spike)**: passed. The `&1` label of atom 8 (a `<tspan>` with the test id) was found and dragged headless by exactly (−60, +60); the `(S)` label, the atom and the KET were unchanged. Calculate CIP put the label back at its default box and kept the stereo groups. The spike spec was deleted.
- **Phase 1**: fixture exported with `verify-ketcher` (CXSMILES `|o1:2,&1:6,8|` + Calculate CIP); helpers added.
- **Phase 2**: 13/13 passed against the production build (`npm run serve:standalone`, `DOCKER=false`), 39/39 with `--repeat-each=3`. Autotests `tsc` and Prettier are clean.
