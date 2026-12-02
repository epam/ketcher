## Why

Editing a default library monomer through the Monomer Creation Wizard's "Edit" action (shipped by `edit-monomers-from-macromolecules-mode` / issue #9370) permanently supersedes the bundled definition at the same template ref — `Editor.updateMonomersLibrary` overwrites `_monomersLibrary`/`_monomersLibraryParsedJson` in place, and no pristine copy of the original is kept anywhere. A user who edits a default monomer by mistake, or simply wants their original back, currently has no way to undo it short of clearing all of Ketcher's persisted state.

Issue #8926 asks for a safe, explicit "Revert to Default…" action on the library card of such an "edited monomer" — one that shares its type and code with a bundled default monomer. The issue notes the work was postponed pending a change in logic from issue #9370; #9370 is closed, and its library-card three-dot menu (`MonomerLibraryContextMenu`, with "Edit", "Duplicate and Edit", and — via the already-shipped `delete-monomer-from-library` change — "Delete") is live in code, so this change is unblocked.

## What Changes

- Add a `Revert to Default...` item to the existing library-card three-dot menu (`MonomerLibraryContextMenu.tsx`), visible only for **edited monomers**: non-ambiguous monomers whose template ref was superseded via "Edit" (same type + code as a bundled default monomer, content since overwritten).
- Add the piece of state the codebase currently has no equivalent of: a **pristine snapshot of the bundled default library**, captured once before any stored or session edits are replayed, so a superseded entry's original definition is still recoverable after being overwritten. Also use this snapshot to tell "edited" apart from "untouched default" monomers.
- On click, branch into one of four outcomes per issue §6.1.2, ordered so the blocking case always wins over a warning:
  1. **Default version cannot satisfy the monomer's preset participation** (missing a required attachment point) — block with an "OK"-only error, regardless of canvas presence. No revert happens.
  2. **Neither on canvas nor in an (satisfiable) preset** — revert immediately, no modal.
  3. **On canvas only** — confirm ("Monomer present on canvas", Yes/Cancel, default Cancel).
  4. **In a satisfiable preset only** — confirm ("Monomer participates in a preset", Yes/Cancel, default Cancel).
  5. **Both on canvas and in a satisfiable preset** — combined confirm ("Monomer present on canvas and participates in a preset", Yes/Cancel, default Cancel).
- A confirmed (or immediate) revert does not add anything to persisted storage — it replaces just that one library entry with the pristine bundled default (nothing else in the library is touched), then deletes the stored edit(s) that caused the monomer to diverge from it. Nothing about the monomer is left in storage afterward, so a future base-library update to it is picked up normally. Canvas instances of the monomer are never touched by a revert, in any outcome — matching the ticket's explicit "will not change the instances... present on canvas" wording.

## Capabilities

### New Capabilities

- `monomer-library-revert-to-default`: the "Revert to Default..." library-card menu item, edited-monomer detection against a retained pristine default snapshot, the preset-compatibility check that decides between the warning and the blocking error, and the revert itself (library data restore, canvas left untouched).

### Modified Capabilities

- none. No capability in `.memory-bank/features/` yet covers the library-card menu; the related work is still in progress as the unarchived changes `edit-monomer-wizard-dialog` (#8921), `edit-monomers-from-macromolecules-mode` (#9370), `monomer-context-menu-edit-options`, and `delete-monomer-from-library` (#8927).

## Impact

- **`ketcher-core`** (`Editor.ts`): capture a pristine default-library snapshot in `loadDefaultMonomersLibrary`/`setMonomersLibrary`, before `applyStoredMonomerLibraryUpdates` replays any edits; add `isEditedDefaultMonomer(monomer)`, which derives "edited" by deep-comparing the live entry against the snapshot (no separate tracked state), and `revertMonomerToDefault(monomer)`. Reverting finds the one affected entry in `_monomersLibrary`/`_monomersLibraryParsedJson` and replaces it with a clone of the snapshot's version — no other entry is touched, nothing is rebuilt — then deletes that ref's persisted edit entries from `localStorage`; it writes nothing new. Add `canDefaultMonomerSatisfyPresets(monomer)`, comparing the edited monomer's own attachment points against the default's (both via `BaseMonomer.getAttachmentPointDictFromMonomerDefinition`) rather than the exact per-preset requirement — this needs no preset-connection logic, so `MonomerCreationWizard.utils.ts`'s own preset-attachment-point helper (`getPresetRequirements`) stays private to `ketcher-react`, untouched by this change.
- **`ketcher-macromolecules`**: `MonomerLibraryContextMenu.tsx` gains the new item and its visibility rule; `MonomerLibraryContextMenu.utils.ts` gains `getRevertConfirmation` / `getRevertBlockedByPresetError` mirroring the existing (unlocalized) `getDeleteConfirmation`, plus the preset-compatibility check built on `editor.getReferencingPresets`. Unlike their `delete` counterpart, these two are localized: they take an i18next `TFunction` and resolve their copy from new `contextMenu.monomerLibrary.*` keys in `macromoleculesDialogs.json` (`en`/`es`/`zh-CN`), following the same pattern `SequenceItemContextMenu`'s helpers already use. Reuses the existing `openConfirmationDialog` and `openErrorModal` editor events — no new modal components. A successful revert (immediate or confirmed) also explicitly closes the library-card context menu.
- **`ketcher-autotests`**: `LibraryPresetOption.RevertToDefault` test id (added to the existing enum shared by monomer and preset card menus) and new E2E specs, pending the usual testing.md go-ahead.
- Out of scope, tracked by other issues/changes: context menu on the micromolecules canvas (#7864), the "Edit monomer" window (#8921), editing one/all canvas instances (#8922/#8923), deleting/modifying an attachment point that participates in bonds on canvas (#8924), entering the wizard from an expanded monomer selection (#8925), and deleting the monomer in the library (#8927, already shipped — this change only adds the sibling "Revert to Default..." item next to the existing "Delete").
- No public API changes, no new external dependencies, no on-disk/KET format changes.
