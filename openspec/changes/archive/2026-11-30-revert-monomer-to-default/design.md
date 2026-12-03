## Context

`MonomerLibraryContextMenu.tsx` already renders a three-dot menu on non-ambiguous monomer library cards with `Edit`, `Duplicate and Edit`, and (via the shipped `delete-monomer-from-library` change) `Delete`. `Delete` is shown only for `editor.isUserMadeMonomer(item)` — a monomer whose template ref was added as a brand-new entry (`persistentUserCreatedMonomerRefs`, populated only in the "new ref" branch of `Editor.updateMonomersLibrary`).

"Edit" takes the opposite path: `MonomerCreationWizard.library.ts`'s `saveLibraryMonomer`, when the submitted type and code match the original, calls `editor.updateMonomersLibrary(ket, originalRef, true)`. That hits the **supersede** branch of `updateMonomersLibrary` (`existingMonomerIndex !== -1`), which overwrites `_monomersLibrary[existingMonomerIndex]` and `_monomersLibraryParsedJson[ref]` with the new content while keeping the same id and ref. Nothing records that this ref changed, and nothing keeps the overwritten content around. `persistentUserCreatedMonomerRefs` is not touched by this branch, so an edited default monomer is correctly `!isUserMadeMonomer` — but there is also no positive signal that it *is* an edited default, and no way to recover the pre-edit content.

The bundled default library is loaded once per session in `Editor.loadDefaultMonomersLibrary` → `setMonomersLibrary(monomersDataRaw)`, and only afterwards does `initializeMonomersLibrary` call `applyStoredMonomerLibraryUpdates()` to replay any persisted edits/creates from `localStorage` on top of it. The moment between those two calls is the only point in the current code where `_monomersLibrary` holds the untouched bundled defaults — and that moment is never captured.

Separately, `MonomerCreationWizard.utils.ts` already computes, for the wizard's own preset-participation warning, the union of attachment points a monomer must keep to remain valid in every RNA preset that references it (`getPresetRequirements`, private to that file, feeding `editAllPresetWarning` / `editAllPresetError`). This change does not reuse that computation (see Decision 4's revision below) — it stays exactly as it is, untouched by this change.

## Goals / Non-Goals

**Goals:**

- Add `Revert to Default...` to the library-card menu, visible only for edited default monomers.
- Capture and retain a pristine snapshot of the bundled default library, independent of the live, editable `_monomersLibrary`.
- Decide between the four outcomes in issue §6.1.2 (immediate revert, on-canvas warning, preset warning, blocking preset error, combined warning) using the existing confirmation/error modal primitives.
- Restore the bundled definition at the same ref/id on confirmed revert, without touching canvas instances.

**Non-Goals:**

- Context-menu entry points on the micromolecules canvas, the "Edit monomer" window, single/all-instance canvas editing, AP-deletion-on-canvas, wizard entry from an expanded selection, and library-card deletion — all covered by other issues/changes (#7864, #8921–#8925, #8927).
- Reverting a **user-made** monomer (one with no bundled default counterpart) — `Revert to Default...` and `Delete` are mutually exclusive by construction (edited vs. user-made are disjoint sets), so there is nothing to revert to for a user-made monomer.
- Any change to how "Edit" itself decides supersede-vs-add, or to the wizard's own preset warning UI or its `getPresetRequirements` computation — the revert gate (Decision 5) does not reuse it and leaves it untouched.

## Decisions

### Decision 1 — Capture the pristine default snapshot once, at load time, not by re-fetching at revert time

Inside `loadDefaultMonomersLibrary`, immediately after `setMonomersLibrary(monomersDataRaw)` succeeds and before `initializeMonomersLibrary` calls `applyStoredMonomerLibraryUpdates()`, copy `_monomersLibrary` and `_monomersLibraryParsedJson` into new module-scope fields (`defaultMonomersLibrarySnapshot` / `defaultMonomersLibraryParsedJsonSnapshot`), parallel to the existing `persistentMonomersLibrary` / `persistentMonomersLibraryParsedJson` caching. These are never mutated after capture.

**Alternatives considered:** re-calling `loadDefaultMonomersData()` and re-parsing it on demand when the user clicks "Revert to Default…" — rejected: turns a library-card click into an async, network/IO-dependent operation for data that is already in memory moments after startup, and risks a mismatch if a host app swaps the default data source mid-session via `ketcher.replaceMonomersLibrary`.

### Decision 2 — Derive "edited" by comparing current content against the snapshot, with no extra tracked state

`Editor.isEditedDefaultMonomer(monomer)` resolves the monomer's ref, looks up the same ref in `defaultMonomersLibraryParsedJsonSnapshot`, and returns `false` if no default counterpart exists there (a user-made monomer never has one). Otherwise it deep-compares (`lodash.isEqual`) the live `_monomersLibraryParsedJson[ref]` against the snapshot's entry for that ref and returns `true` when they differ — named `isEditedDefaultMonomer` rather than the ticket's shorter "edited monomer" phrasing because `updateMonomersLibrary` already has an unrelated local closure literally named `isEditedMonomer` (it means "is this the monomer the current call's `editedMonomerRef` points to," a different, call-scoped concept); reusing that name for this persisted, cross-call concept would be confusing even though the two never collide at compile time.

This needs no new module-scope state and nothing to populate or reset: the snapshot from Decision 1 is the only input besides the library's own current content, so it stays correct automatically through edits and reverts (Decision 3), with nothing to keep in sync.

**Alternatives considered:** a parallel positive-inclusion `Set<string>` (`persistentEditedDefaultMonomerRefs`), populated at the one place a supersede happens and reset on every rebuild, mirroring `persistentUserCreatedMonomerRefs` — this was the first implementation, and it works, but it is a second piece of mutable module state that exists solely to cache a fact the snapshot can already answer directly; rejected per explicit feedback that the extra state was unnecessary complexity for a value a comparison can produce on demand. The comparison is O(one template's size) and only runs when a card's menu opens, not on every render.

### Decision 3 — `Editor.revertMonomerToDefault(monomer)` patches just the one library entry, then deletes the stored edit

Reverting touches only the reverted ref — nowhere else in `_monomersLibrary` / `_monomersLibraryParsedJson`, and nothing is rebuilt from scratch. It finds the ref's current index in `_monomersLibrary` (the same `!isAmbiguousMonomerLibraryItem` + ref-match idiom used throughout `Editor.ts`) and overwrites that one slot with a shallow clone of the matching entry from `defaultMonomersLibrarySnapshot` / `defaultMonomersLibraryParsedJsonSnapshot` (cloned, including a fresh `props` object, so a later edit mutating `props.id` in place — as the supersede branch of `updateMonomersLibrary` does — can never reach back into the shared, never-mutated snapshot). It then removes every entry whose `editedMonomerRef` equals that ref from `SettingsManager.monomerLibraryUpdates` and writes the filtered list back — nothing new is ever written for the revert itself. Dispatch `events.updateMonomersLibrary`.

Both `_monomersLibrary` and `_monomersLibraryParsedJson` are the same array/object instances already cached in `persistentMonomersLibrary` / `persistentMonomersLibraryParsedJson` within a session (see `initializeMonomersLibrary` / `setMonomersLibrary`'s `'cached'` branch), so mutating the one slot in place is enough for every other editor instance in the session to see the correction too — exactly how `updateMonomersLibrary`'s own supersede branch already behaves, with no extra resync step needed.

Since the ref's edit entry is gone from storage, a future Ketcher release that changes this monomer's bundled definition is picked up normally on the user's next load — there is nothing left pinning it to the old content, unlike a scheme that writes a counteracting "revert" record.

**Alternatives considered:**

- Persisting a dedicated `{ revertedMonomerRef: ref }` marker (this change's first implementation) — rejected on direct instruction: the user does not want a revert to leave *any* record in `localStorage`, counteracting or otherwise. It also still left a permanent, ever-growing entry for every revert, which deleting the original edit avoids.
- Persisting the revert as a normal edit update (`{ data: <snapshot's KET template>, editedMonomerRef: ref }`), replayed through `updateMonomersLibrary`'s existing supersede branch — rejected: that branch previously also marked a ref as edited, so replaying it would have immediately re-marked the just-reverted ref as edited (moot now that Decision 2 derives "edited" by comparison instead of tracking it, but the entry would still be a needless permanent record).
- Deleting the stored edit(s) and then rebuilding the whole in-memory library from the snapshot plus whatever stored updates remain (this change's second implementation) — rejected per explicit feedback that it was unnecessary: a single-ref patch produces the identical end state for the reverted ref, without the cost and risk of a full rebuild — it also needed to reset and replay `persistentUserCreatedMonomerRefs` and had a real trade-off where any session-only (non-persisted) `ketcher.updateMonomersLibrary` addition for an unrelated monomer got wiped by the rebuild and had to be re-added by the host. The single-ref patch touches nothing else, so that trade-off no longer exists.

### Decision 4 — Out of scope: `MonomerCreationWizard.utils.ts`'s own preset-attachment-point computation is untouched

This change's first implementation moved `getPresetRequirements` (private to `ketcher-react`'s `MonomerCreationWizard.utils.ts`) into `ketcher-core` as an exported `getRequiredPresetAttachmentPoints`, so the revert gate (Decision 5) could reuse it alongside the wizard's own preset-participation warning. Decision 5 no longer needs that computation at all, which leaves `getRequiredPresetAttachmentPoints` with only its original caller — so the move was reverted per explicit feedback once that became clear: `getPresetRequirements` and its helpers (`sortAttachmentPoints`, `addDefaultRnaPresetAttachmentPoints`) are back in `MonomerCreationWizard.utils.ts`, private and unexported, exactly as they were before this change. `ketcher-core`'s `helpers.ts` gained nothing from this change.

**Alternatives considered:** keeping `getRequiredPresetAttachmentPoints` in `ketcher-core` anyway, as a reasonable independent home for a well-tested utility, even with only one caller — rejected per explicit feedback: a cross-package move with a single consumer and no other benefit is unwanted complexity; moving it back is simpler and keeps this change's footprint limited to what it actually uses.

### Decision 5 — Outcome selection order: blocking error first, then the three-way canvas/preset table

Compute preset compatibility first via a new `Editor.canDefaultMonomerSatisfyPresets(monomer)`. Rather than recomputing the exact set of attachment points the monomer's presets structurally need (the same kind of computation as the wizard's own `getPresetRequirements`, which involves preset-connection parsing, RNA default-wiring heuristics, and a sort that this call site doesn't actually need), it tests the **edited monomer's own current attachment points** — derived with `BaseMonomer.getAttachmentPointDictFromMonomerDefinition(monomer.attachmentPoints)` — against the bundled default's own attachment points, from the snapshot, derived the same way. A preset connection can only reference an attachment point the monomer it connects to actually exposes, so the edited monomer's own attachment points are always a superset of (or equal to) whatever its presets actually use; checking the default against all of them is simpler and never misses a point a preset could be relying on, at the cost of occasionally blocking a revert the exact per-preset computation would have allowed (the default is missing an attachment point of the edited version that no preset happens to use). `ketcher-macromolecules` calls this boolean plus the already-public `getReferencingPresets(monomer).length > 0` and `isMonomerPlacedOnCanvas(monomer)` — it never needs to know the snapshot exists. If incompatible, show the blocking error (`editor.events.openErrorModal.dispatch({ errorTitle: 'Monomer participates in a preset', errorMessage: '...' })`) and stop — no revert, regardless of canvas presence, per issue §6.1.2.4's precedence rule. Otherwise, branch on `{ isMonomerPlacedOnCanvas, participatesInPreset }` exactly like the existing delete decision table, using `editor.events.openConfirmationDialog.dispatch({ title, confirmationText, onConfirm })` for the three modal outcomes and calling `revertMonomerToDefault` directly for the no-modal outcome.

| On canvas | In preset(s), compatible | In preset(s), incompatible | Action |
|---|---|---|---|
| any | any | yes | block: error "Monomer participates in a preset", OK only |
| no | no | no | revert immediately, no modal |
| yes | no | no | confirm "Monomer present on canvas" |
| no | yes | no | confirm "Monomer participates in a preset" |
| yes | yes | no | confirm "Monomer present on canvas and participates in a preset" |

**Alternatives considered:**

- Computing the exact per-preset requirement, the way `getPresetRequirements` does for the wizard (this change's first implementation, briefly promoted into `ketcher-core` as `getRequiredPresetAttachmentPoints` — see Decision 4) — rejected per explicit feedback against its sorting and preset-connection-parsing complexity for this call site; the superset check above is simpler, needs no access to `_monomersLibraryParsedJson` or preset data at all, and is strictly at least as safe (never permits a revert the exact check would have blocked), only possibly more conservative.
- A bespoke modal per outcome instead of the generic `openConfirmationDialog` / `openErrorModal` events — rejected for the same reason `delete-monomer-from-library` rejected it: none of the five outcomes need UI beyond title/message/buttons, and both generic events already exist and are used for the sibling delete flow.

## Risks / Trade-offs

- **[Risk]** The pristine snapshot is captured once per session; if a host app calls `ketcher.replaceMonomersLibrary` with a different base library after startup, the snapshot still reflects the library in place when `loadDefaultMonomersLibrary` last ran. → **Mitigation:** `replaceMonomersLibrary` does not currently re-run `loadDefaultMonomersLibrary`, so this matches the existing lifetime of `persistentMonomersLibrary`; no new staleness class is introduced.
- **[Risk]** Re-editing a user-made monomer (one with no bundled counterpart) through "Edit" also hits the supersede branch of `updateMonomersLibrary`. → **Mitigation:** `isEditedDefaultMonomer` (Decision 2) returns `false` outright whenever the ref has no entry in `defaultMonomersLibraryParsedJsonSnapshot`, so a user-made monomer being re-edited never becomes "revertable," regardless of how many times it is superseded.

## Migration Plan

None. No persisted-data schema changes: reverting only ever deletes existing entries from the same `SettingsManager.monomerLibraryUpdates` storage every edit already uses — it never introduces a new stored shape. The new snapshot is in-memory, rebuilt every session from the same bundled data already being loaded, and "edited" status is derived from it on demand rather than tracked separately.

## Open Questions

- The ticket's §6.1.2.4 combined-warning text reads "...will not cause instances of this monomer on canvas to be changes, but will change..." — likely a typo for "changed." This change uses the text verbatim as written in the issue; confirm final copy with product/UX before shipping, as `delete-monomer-from-library` did for its own modal text.
- The ticket does not specify where `Revert to Default...` sits relative to `Edit` / `Duplicate and Edit` / `Delete` beyond "Revert to Default..." and "Delete" in that order among the two *new* items in requirement 6. Since `Delete` and `Revert to Default...` are mutually exclusive (edited vs. user-made monomers never overlap), this change places `Revert to Default...` directly above `Delete`'s position in the item list; confirm with design if a separator or different grouping is wanted once the UI section (currently "TBD" in the issue) is filled in.
