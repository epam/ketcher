# Tasks

## 1. Trimmed bond plate contour

- [x] 1.1 In `rebond.ts`, extract the contour-point calculation into a private function with a "trim ends" option, keep `getSelectionPoints(render, isHighlight)` returning exactly the points it returns today, and add a unit test (`ketcher-core/__tests__/application/render/restruct/`) that compares those points before and after for a regular and a stereo bond. Verify with `cd packages/ketcher-core && npm run test:unit`.
- [x] 1.2 Make `getSelectionContour` use the trimmed contour for the selection plate and the hover plate, and keep `isHighlight = true` unchanged. Add unit tests that no point of the drawn contour lies beyond the half-bond end points along the bond axis, for a regular bond and a stereo bond, and that a very short bond does not invert. Verify with the same command.
- [x] 1.3 Confirm the hit area is unchanged: the `getSelectionPoints` tests of 1.1 pass (the click hit area is that polygon), and the existing `closest.test.ts` and `Bond.test.ts` pass. Verify with `cd packages/ketcher-react && npm run test:unit`.

## 2. Visual check against the mockup

- [x] 2.1 Run `verify-ketcher` on the mockup states: `O=C1CCCC1` with one bond selected and its atoms not, with an atom and a bond selected, and with everything selected, at 400% and 40% zoom. Save the screenshots and attach them to the PR; the unselected atom must be visible in every state. The driver cannot hold the pointer over an item, so the hover plate is covered by the shared contour unit tests only.
- [x] 2.2 Compare the screenshots with the issue's mockups. The first implementation keeps the band thickness, as `design.md` says; the comparison showed the same pattern as the mockup (flat-ended band at unselected atoms, rounded lobe at selected atoms), so no constant changed.

## 3. Regression

- [x] 3.1 Run `npm test` and `npm run test:types` from the root and compare with the baseline. Verify that no new failing line appears.

## Workflow follow-up

- Update the Playwright baselines of the specs in `ketcher-autotests` whose screenshots show a selected or hovered bond, once the PR is open and CI has produced the new images (`SNAPSHOTS.md`). Review each diff against the mockup. No new spec is written without the user's approval (`testing.md`).
- Confirm the band thickness and the size of the rounded lobe with the design owners.

## Memory Bank (at archive)

- `.memory-bank/features/selection.md`: fold in the four requirements of the delta and their scenarios.
- `.memory-bank/modules/rendering.md`: add that the micromolecules bond selection and hover plate is trimmed at the bond's end points and that the bond's click hit area keeps the untrimmed contour.
- `domain.md`, `glossary.md`, `invariants.md`, `formats/`, and ADRs: none expected. The change is drawing only and touches no model, format, or rule.
