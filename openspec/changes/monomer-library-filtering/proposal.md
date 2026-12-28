# Proposal

## Why

As the monomer library grows through API-loaded custom content, users have no way to narrow it down beyond free-text search and a presets-only phosphate-position filter. GitHub issue [epam/ketcher#12607](https://github.com/epam/ketcher/issues/12607) asks for a unified "Filter library" panel, opened from an icon next to the search bar, that filters by where a monomer/preset came from (default library, natural subset, recently added), by alias/modification-type presence, by attachment points, and by arbitrary user-supplied tags — replacing the existing presets-only phosphate filter in the same panel.

## What Changes

- Add a filter icon next to the monomer library search bar (all four tabs: Favorites, Peptides, RNA, CHEM) that opens a "Filter library" popup.
- Add three origin checkboxes — **Default library**, **Natural monomers**, **Recently created** — derived from existing/extended data rather than a new per-monomer flag:
  - *Default* = present in the already-existing pristine default-library snapshot (the one `revertMonomerToDefault` already keeps), matched by template id/ref.
  - *Natural* = a *subset of Default*: every component monomer is not a modification, reusing the existing "is this monomer a modification of its natural analogue" predicate (`BaseMonomer.isModification`, shipped for epam/ketcher#5629 / epam/ketcher#3734) rather than a new natural/custom classifier. Only selectable while Default library is checked (child requires parent).
  - *Recently created* = added to the library during the current page session (via `updateMonomersLibrary`/`replaceMonomersLibrary` or the Monomer Creation Wizard), tracked as new in-memory, non-persisted editor state — distinct from monomers merely *replayed* from a prior session's localStorage updates at startup. Only selectable while Default library is *unchecked* (recently-created monomers are never part of the default-library snapshot). There is no separate "Custom library" checkbox; "custom" is simply "Default library unchecked."
  - The three origin checkboxes combine with AND, not OR: every checked condition must hold. Default library and Recently created can never both be checked (checking Default library unchecks and disables Recently created), so there is no "mutually exclusive, empties the result" case to handle for origin.
- Add an optional `tags?: string[]` property on monomer templates and RNA preset (monomer-group) templates, in both the KET format (`IKetMonomerTemplate`, `IKetMonomerGroupTemplate`) and the runtime `MonomerItemType.props`/preset data, already settable today through the existing `updateMonomersLibrary`/`replaceMonomersLibrary` APIs (no new API parameter — just a new recognized field on the data those calls already accept). The filter panel surfaces a removable-chip multi-select populated from the distinct tags present across the currently loaded library (the Figma mock's "My Library"/"other" chips are example tag values, not a new named-library concept).
- Add a "Properties assigned" multi-select for HELM alias / BILN alias / IDT alias / AxoLabs alias / modification-type **presence** (boolean "has this property," not a value search — value search already exists via the search box).
- Add an "Attachment points" control: a multi-select offering fixed **R1 (terminal)**/**R2 (terminal)** options (monomer's attachment-point set is exactly that one point) plus the plain Rn names actually present in the currently loaded library (up to its highest Rn, not a fixed R1-R8); a plain Rn selection matches by **contains** (monomer's attachment points are a superset of the selection) - there is no separate "only" mode, since an exact-match need is already covered by the terminal options.
- Move the existing presets-only phosphate filter (5′-phosphate / 3′-phosphate / no-phosphate), today a separate popup anchored to the RNA tab's presets section (`PresetPhosphateFilterPopup`), into this same panel, reusing its existing Redux state; remove its old standalone trigger from the presets section per issue requirement 3.
- All filter dimensions combine with AND; filters apply only when the user clicks **Apply filters**; **Reset to Default** returns every control to the no-filter default state.
- No breaking changes: the new `tags` field is optional and additive to the KET format and the `MonomerItemType` props bag.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `macromolecules`: the "Monomer library" user-interaction behavior gains a Filter library panel (origin, tag, property, and attachment-point filtering) and loses the standalone presets phosphate-filter popup (folded into the new panel).

## Impact

- `packages/ketcher-core/src/application/formatters/types/ket.ts` — `tags?: string[]` on `IKetMonomerTemplate` and `IKetMonomerGroupTemplate`.
- `packages/ketcher-core/src/domain/types/monomers.ts` — `tags?: string[]` on `MonomerItemType.props`; equivalent on the RNA preset (`IRnaPreset`) type.
- `packages/ketcher-core/src/domain/serializers/ket/*` (`fromKet`/`toKet`) — parse/serialize `tags` through the existing template pipeline; custom-library merge/upsert preserves it.
- `packages/ketcher-core/src/application/editor/Editor.ts` — new in-memory "added this session" tracking for the Recently-created filter, separate from the persisted-update replay path; expose the default-snapshot membership check already backing `revertMonomerToDefault` for Default-library derivation.
- `packages/ketcher-core/src/domain/entities/BaseMonomer.ts` (`isModification`) and `packages/ketcher-core/src/domain/helpers/monomers.ts` — extract a pure, template-level version of the modification predicate usable without a canvas `BaseMonomer` instance, for the Natural filter.
- `packages/ketcher-macromolecules/src/components/monomerLibrary/` — new filter icon + popup next to the search bar (`MonomerLibrary.tsx`, `styles.ts`), new Redux slice state for the unified filter (origin checkboxes, tags, properties, attachment points), applying/resetting on demand; `monomerLibraryList/MonomerList.tsx` (or equivalent) applies the combined predicate alongside the existing search filter.
- `packages/ketcher-macromolecules/src/components/monomerLibrary/RnaBuilder/RnaElementsView/PresetPhosphateFilterPopup.tsx`, `RnaElementsAccordionView.tsx`, `RnaElementsTabsView.tsx` — remove the standalone trigger; reuse the existing `rna-builder` phosphate-filter state from the new unified panel instead.
- `.memory-bank/features/macromolecules.md`, `.memory-bank/modules/monomer-library.md`, `.memory-bank/formats/ket-2.0-specification.md`, `.memory-bank/glossary.md` — documented at archive time (deltas drafted now under this change's `memory-bank/` folder).
