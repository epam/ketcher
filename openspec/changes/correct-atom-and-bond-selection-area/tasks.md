# Tasks

## 1. Trimmed bond plate contour

- [ ] 1.1 In `rebond.ts`, extract the contour-point calculation into a private function with a "trim ends" option, keep `getSelectionPoints(render, isHighlight)` returning exactly the points it returns today, and add a unit test (`ketcher-core/__tests__/application/render/restruct/`) that compares those points before and after for a regular, a double and a stereo bond. Verify with `cd packages/ketcher-core && npm run test:unit`.
- [ ] 1.2 Make `getSelectionContour` use the trimmed contour for the selection plate and the hover plate, and keep `isHighlight = true` unchanged. Add unit tests that no point of the drawn contour lies beyond the half-bond end points along the bond axis, for an unlabelled atom end, a labelled atom end and a stereo bond. Verify with the same command.
- [ ] 1.3 Confirm the hit area is unchanged: the existing `closest.test.ts` and `Bond.test.ts` pass, and a new test shows `findClosestBond` still returns the bond for a click inside the old end cap. Verify with `cd packages/ketcher-react && npm run test:unit`.

## 2. Visual check against the mockup

- [ ] 2.1 Run `verify-ketcher` on the mockup states: `O=C1CCCC1` with ring bonds selected and atoms not, then with atoms added, then a ring with one atom left unselected, at 100%, 50% and about 30% zoom, for selection and for hover. Save the screenshots and attach them to the PR; the unselected atom must be visible in every state.
- [ ] 2.2 Compare the screenshots with the issue's mockups. If the band thickness or the rounded end needs adjusting, change the one constant, and record the final value and why in `design.md`. Verify by re-running the screenshots.

## 3. Regression and E2E baselines

- [ ] 3.1 Run `npm test` and `npm run test:types` from the root and compare with the baseline. Verify that no new failing line appears.
- [ ] 3.2 List the Playwright specs in `ketcher-autotests` whose screenshots show a selected or hovered bond, and update their baselines once the PR is open, as `SNAPSHOTS.md` says. Verify that each updated image differs only in the bond highlight ends. No new spec is written without the user's approval (`testing.md`).

## Memory Bank (at archive)

- `.memory-bank/features/selection.md`: fold in the four requirements of the delta and their scenarios.
- `.memory-bank/modules/rendering.md`: add a line that the bond selection and hover plate is trimmed at the bond's end points and that the bond's hit area uses the untrimmed contour, if the file describes plates; otherwise leave it.
- `domain.md`, `glossary.md`, `invariants.md`, `formats/`, and ADRs: none expected. The change is drawing only and touches no model, format, or rule.
