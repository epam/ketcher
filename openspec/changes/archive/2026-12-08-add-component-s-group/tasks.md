# Tasks

## 1. Core: model, rendering, files

- [x] 1.1 Add `componentOrder` to the S-group data and a helper that returns the abbreviation `c` or `c<order>`; verified by a unit test
- [x] 1.2 Draw brackets for `COM` and set the lower-right text to the abbreviation in `resgroup.ts` and `SGroupRenderer.ts`; verified in the app (3.2)
- [x] 1.3 KET: add `COM` to the type enum and `componentOrder` (integer, optional; the reader drops a value outside 1 to 999) to `schema.json`, regenerate `compiledSchema.js`, and read and write the order in the KET reader and writer; verified by a KET round-trip unit test with and without an order
- [x] 1.4 Molfile V2000: replace the empty `COM` post-load handler, add `COM` to `prepareForSaving` and `saveToMolfile`, read `M  SNC` into `componentOrder`, and write `M  SNC` for components with an order; verified by unit tests that save and reload V2000 with and without an order

## 2. React: dialog and form converter

- [x] 2.1 Check how the form handles an empty integer input, then add the `COM` entry after `SUP` in the `sgroup` schema with the optional `componentOrder` (minimum 1, maximum 999) and the `en`, `es`, `zh-CN` strings; verified in `sgroup.test.tsx`: type order, empty is valid, `0` / negative / fraction / text are invalid
- [x] 2.2 `fromSgroup` / `toSgroup` (`structconv.ts`): open a `COM` group with its order, and create a component without `componentOrder` when the field is empty; verified in `structconv.test.ts`
- [x] 2.3 Compute the highest component order plus one when the dialog is opened for a new S-group, pass it to the dialog, and use it as the initial value when `Component` is selected; no suggestion for an existing S-group; verified by unit tests for the calculation and for the dialog (suggested value, no suggestion, cleared suggestion, switching type and back)
- [x] 2.4 Add `COM` to `supportedSGroupTypes`; verified in the app: a KET and a Molfile with a component load with no unsupported-type question

## 3. Verification

- [x] 3.1 `npm run test:types` passes and the unit tests of `ketcher-core` and `ketcher-react` pass (build core before the react tests)
- [x] 3.2 In the app: create a component without an order and one with an order, check the suggested next order, edit an order, clear it, undo and redo, save and reopen as KET and Molfile V2000; screenshots taken
- [x] 3.3 In the app with standalone Indigo: Molfile V3000, Layout and one other Indigo-backed format on a structure with a component; record whether the group and its order are kept
- [x] 3.4 In the app: two components in Molecules mode and after a switch to Macromolecules mode and back
