## 1. Pristine Default Snapshot (ketcher-core)

- [x] 1.1 In `Editor.loadDefaultMonomersLibrary`, after `setMonomersLibrary(monomersDataRaw)` succeeds and before `initializeMonomersLibrary` replays stored updates, capture `_monomersLibrary` and `_monomersLibraryParsedJson` into new module-scope snapshot fields (`defaultMonomersLibrarySnapshot`, `defaultMonomersLibraryParsedJsonSnapshot`), parallel to the existing `persistentMonomersLibrary` caching
- [x] 1.2 Add a lookup helper to find a snapshot entry by template ref, for use by the edited-monomer check and the revert itself

## 2. Edited-Monomer Detection (ketcher-core)

> Revised: no separate tracked state — "edited" is derived on demand from the snapshot. See design.md Decision 2.

- [x] 2.1 Add `Editor.isEditedDefaultMonomer(monomer): boolean` (named to avoid clashing with an unrelated local `isEditedMonomer` closure already inside `updateMonomersLibrary`): resolve the ref, return `false` if it has no entry in `defaultMonomersLibraryParsedJsonSnapshot` (no default counterpart — e.g. a user-made monomer), otherwise deep-compare (`lodash.isEqual`) the live `_monomersLibraryParsedJson[ref]` against the snapshot's entry and return whether they differ

## 3. Revert Execution (ketcher-core)

> Revised twice: reverting no longer patches a counteracting marker into storage, and (this revision) no longer rebuilds the whole library either. It patches just the one affected entry in place, then deletes the monomer's persisted edit(s) from storage — see design.md Decision 3.

- [x] 3.1 Add `Editor.revertMonomerToDefault(monomer: MonomerItemType)`: resolve the ref, guard that a default counterpart exists (both the snapshot's `MonomerItemType` and its parsed-JSON template), find the ref's current index in `_monomersLibrary`
- [x] 3.2 Overwrite that one index in `_monomersLibrary` with a clone of the snapshot's `MonomerItemType` (including a fresh `props` object, so a later edit's in-place `props.id` mutation can never reach the snapshot), and overwrite `_monomersLibraryParsedJson[ref]` with a clone of the snapshot's parsed template — no other entry in either structure is touched
- [x] 3.3 Filter `SettingsManager.monomerLibraryUpdates` to drop every entry whose `editedMonomerRef` equals that ref, and write the filtered list back — no new entry is ever written for the revert itself
- [x] 3.4 Dispatch `events.updateMonomersLibrary` after a successful revert
- [x] 3.5 Remove the now-dead `revertedMonomerRef` replay branch from `applyStoredMonomerLibraryUpdates` (an artifact of the first implementation) and the private `reinitializeMonomersLibraryFromDefaults` full-rebuild helper (an artifact of the second implementation) — neither is needed by the single-ref patch

## 4. Shared Preset-Attachment-Point Utility (ketcher-core refactor) — reverted

> Revised: this change's first implementation moved `getPresetRequirements` into `ketcher-core` so the revert gate (section 5) could share it with the wizard's own preset warning. Once 5.2 was revised to no longer need that computation at all, the move had only its original caller left, so it was reverted — see design.md Decision 4.

- [x] 4.1 ~~Move `getPresetRequirements` into `ketcher-core`...~~ Reverted: `getPresetRequirements` (and its private helpers `sortAttachmentPoints`, `addDefaultRnaPresetAttachmentPoints`) are back in `MonomerCreationWizard.utils.ts`, unexported, exactly as before this change. `ketcher-core`'s `helpers.ts` is untouched by this change.
- [x] 4.2 ~~Update `MonomerCreationWizard.utils.ts` to import the moved utility...~~ Reverted along with 4.1; confirmed its existing unit tests (`MonomerCreationWizard.utils.test.ts`, `MonomerCreationWizard.library.test.ts` — 20 tests) still pass against the restored local implementation

## 5. Library Card Menu — Revert to Default (ketcher-macromolecules)

- [x] 5.1 Add a `reverttodefault` item to `MonomerLibraryContextMenu.tsx`, positioned directly above `Delete`, hidden unless `editor.isEditedDefaultMonomer(libraryItem)`
- [x] 5.2 Add the preset-compatibility check as `Editor.canDefaultMonomerSatisfyPresets` in `ketcher-core` (kept there rather than in `ketcher-macromolecules` so the default-library snapshot stays private to `Editor`). Revised: instead of computing the exact per-preset requirement via `getRequiredPresetAttachmentPoints`, it derives the edited monomer's own attachment points via `BaseMonomer.getAttachmentPointDictFromMonomerDefinition(monomer.attachmentPoints)` and checks the default's attachment points (same helper) against all of them — see design.md Decision 5. `MonomerLibraryContextMenu.tsx` just calls this boolean plus `editor.getReferencingPresets`
- [x] 5.3 Add a `getRevertConfirmation(isOnCanvas, hasSatisfiablePresets, t)` helper mirroring the existing (unlocalized) `getDeleteConfirmation` shape, and `getRevertBlockedByPresetError(t)` for the blocking case. Unlike `getDeleteConfirmation`, these two take an i18next `TFunction` and resolve their titles/messages through it — new user-facing strings in this change are localized via `MonomerLibraryContextMenu.tsx`'s `useTranslation('macromoleculesDialogs')`, with keys under `contextMenu.monomerLibrary.*` in `en`/`es`/`zh-CN` `macromoleculesDialogs.json`, using the issue's verbatim English copy for the "on canvas," "in a preset," and "combined" titles/messages
- [x] 5.4 Wire the click handler per Decision 5's precedence: incompatible preset participation blocks first (error modal, no revert); otherwise branch on canvas/preset exactly like the delete decision table, calling `editor.revertMonomerToDefault` directly (no modal) or after "Yes" in the matching confirmation modal. Either way, a successful revert explicitly closes the library-card context menu (`contextMenu.hideAll()` plus `setContextMenuActive(false)`) rather than relying on react-contexify's own close-on-click animation, since that animation can be pre-empted by the re-render the revert itself triggers (the item becomes `hidden` once `isEditedDefaultMonomer` turns false)

## 6. Confirmation / Error Modals (ketcher-macromolecules)

- [x] 6.1 Dispatch `editor.events.openConfirmationDialog` for the three confirm outcomes (on canvas / in preset / combined), reusing the existing `ConfirmationDialog` component — no new modal component
- [x] 6.2 Dispatch `editor.events.openErrorModal` with `errorTitle: 'Monomer participates in a preset'` and the issue's verbatim blocking-error message for the incompatible-preset outcome

## 7. Test IDs and Page Objects (ketcher-autotests)

- [x] 7.1 Add `RevertToDefault = 'reverttodefault'` to `LibraryPresetOption` in `tests/pages/constants/contextMenu/Constants.ts` (the enum already covers both monomer and preset card menus — there is no separate `LibraryMonomerOption`)
- [x] 7.2 No new page-object method needed: `Library.ts`'s `getCardMenuItemLocator` / `clickCardMenuItem` already take any `LibraryPresetOption` generically, so `clickCardMenuItem(LibraryPresetOption.RevertToDefault)` works without further changes

## 8. Unit Tests

- [x] 8.1 Unit-test `isEditedDefaultMonomer`'s derivation: supersede of a default monomer marks it edited (and reverting clears that); supersede of a re-edited user-made monomer never does, since it has no snapshot counterpart to compare against. New `application/editor/__tests__/monomerLibraryRevert.test.ts`, bypassing `CoreEditor`'s heavy constructor via `Object.create` (no existing precedent for instantiating it in `ketcher-core`'s own tests — confirmed with the user before building this)
- [x] 8.2 Unit-test `revertMonomerToDefault`: restores snapshot content, keeps the same id, clears the edited flag; that the monomer's persisted edit entry is deleted from storage with no counteracting marker written; that a fresh load afterward shows the default version; and that reverting one monomer leaves other monomers' persisted edits/creations intact
- [x] 8.3 Revised along with section 4's revert: since `getPresetRequirements` ended up back in `MonomerCreationWizard.utils.ts` untouched, this is just confirming its existing preset-warning tests still pass after the move-then-revert round trip (`MonomerCreationWizard.utils.test.ts`, `MonomerCreationWizard.library.test.ts` — 20 tests, unchanged) — see task 4.2
- [x] 8.4 Unit-test the preset-compatibility check (satisfiable vs. not), the outcome-selection precedence (incompatible preset beats on-canvas), and that a successful revert (immediate or confirmed) calls `contextMenu.hideAll()` — added to `MonomerLibraryContextMenu.test.tsx` (7 new tests, 2 of which also assert the menu-close call)

## Memory Bank (at archive)

- `.memory-bank/features/` — this change introduces a new capability with no existing feature file; create (or fold into, if one has been created by a sibling change archived first) a feature file covering the monomer library card menu / lifecycle, including this change's "Revert to Default" deltas.
- `.memory-bank/modules/` — likely touches a module file for the macromolecules monomer library UI and/or the core `Editor`'s monomer-library responsibilities, to document the new pristine-snapshot state, `isEditedDefaultMonomer`, and `revertMonomerToDefault`.
- No `domain.md`, `glossary.md`, `invariants.md`, `formats/`, or ADR changes are anticipated, but re-check against the actual diff at archive time, per AGENTS.md.
