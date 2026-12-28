# Tasks

## 1. `tags` field: KET format and runtime type

- [x] 1.1 Add `tags?: string[]` to `IKetMonomerTemplate` and `IKetMonomerGroupTemplate` (`packages/ketcher-core/src/application/formatters/types/ket.ts`), and `props.tags?: string[]` to `MonomerItemType` (`domain/types/monomers.ts`) plus the equivalent RNA preset (`IRnaPreset`) type. Verify with a `test:types` pass across workspaces.
- [x] 1.2 Carry `tags` through `fromKet`/`toKet` (`domain/serializers/ket/`) the same way `modificationTypes` is carried, for both monomer templates and monomer-group templates. Verify with a unit test round-tripping a KET monomer template and a KET preset/group template with `tags` set, asserting the array survives parse → serialize unchanged.
- [x] 1.3 Confirm the custom-library merge/upsert path (`Editor.updateMonomersLibrary`) preserves `tags` on both insert and in-place replace. Verify with a unit test: load a monomer with `tags: ["My Library"]`, then upsert a replacement for the same id with different `tags`, asserting the final library entry has the new array (not a merge of both).

## 2. Natural-monomer predicate extraction

- [x] 2.1 Extract `BaseMonomer.isModification`'s rule into a pure helper in `domain/helpers/monomers.ts` taking a label and the relevant `props` fields (or a bare `MonomerItemType`), with `BaseMonomer.isModification` delegating to it unchanged. Verify with a unit test asserting the extracted helper returns the same result as the current `isModification` getter for a representative set of natural, modified, and R-group-variant (`D*`-style) monomers.
- [x] 2.2 Add a `isNaturalMonomerItem(monomerItem)` (or equivalently named) predicate combining "has a natural analogue" (`MonomerNaturalAnalogCode !== NO_NATURAL_ANALOGUE`) with "not a modification" (2.1's helper), and an preset-level equivalent requiring every member monomer to be natural. Verify with a unit test per monomer class (peptide, sugar, base, phosphate) and one for a preset with a mixed natural/modified component.

## 3. Origin derivation and session tracking (`ketcher-core`)

- [x] 3.1 Expose a "is this template id/ref present in the default-library snapshot" check from `Editor.ts` (reusing the existing `defaultMonomersLibrarySnapshot`/`defaultMonomersLibraryParsedJsonSnapshot` and the id-matching helper `revertMonomerToDefault` already uses) for Default/Custom derivation. Verify with a unit test: a bundled monomer and a custom-added monomer with distinct ids, asserting the check returns `true`/`false` respectively, and that a bundled monomer edited in place (same id) still returns `true`.
- [x] 3.2 Add a per-`CoreEditor`-instance, non-persisted `Set` of template refs for monomers and for preset/group templates added during the current session, populated inside `updateMonomersLibrary`/`replaceMonomersLibrary` only when the call is not part of `applyStoredMonomerLibraryUpdates`'s startup replay, and inside the Monomer Creation Wizard's save path. Verify with a unit test asserting a ref added via a live `updateMonomersLibrary` call appears in the set, while one added only through the startup replay of a persisted update does not.
- [x] 3.3 Confirm the session-tracking set from 3.2 is scoped per editor instance (not module-level), so a host page with multiple editors doesn't leak one editor's "recent" set into another's. Verify with a unit test constructing two `CoreEditor` instances and asserting their recent-sets are independent.

## 4. Unified filter Redux state (`ketcher-macromolecules`)

- [x] 4.1 Add a filter slice (or extend the existing `library` slice) holding: `defaultLibrary`/`naturalMonomers`/`recentlyCreated` booleans, selected tags, selected property kinds, selected attachment-point names + contains/only toggle, each with a default of "off"/empty. Reuse the existing `rna-builder` slice's `PresetPhosphateFilter` state/selectors/actions as-is rather than duplicating them. Verify with a unit test for the slice's reducers/selectors covering set/reset for each field.
- [x] 4.2 Add a selector/helper combining origin + tags + properties + attachment points + the existing phosphate filter into one predicate over a monomer/preset, AND-ing every selected dimension (OR within the tag multi-select). Verify with unit tests: one per dimension in isolation, and one combining at least two dimensions to confirm AND-combination.
- [x] 4.3 Wire the combined predicate (4.2) into the monomer/preset list-building logic that already applies the free-text search filter, so both narrow the result together. Verify with a unit test asserting a monomer matching the search text but failing the structured filter (or vice versa) is excluded.

## 5. Filter panel UI

- [x] 5.1 Add a filter icon/trigger to `MonomerLibraryHeader`/`MonomerLibraryInputContainer` (`components/monomerLibrary/MonomerLibrary.tsx`, `styles.ts`) next to the search input, opening the new "Filter library" panel; reuse the existing `FilterPopup`/`FilterPopupOption`/`FilterPopupActions`/`FilterPopupResetButton`/`FilterPopupActionButton`/`StyledCheckboxInput` styled components from `RnaElementsView/styles.ts` (relocate to a shared location if they're to be used outside the RNA tab). Verify with `verify-ketcher`: the icon is visible on all four library tabs and opens the panel.
- [x] 5.2 Implement the three origin checkboxes with draft state (matching `PresetPhosphateFilterPopup`'s pattern) and the Natural-monomers-requires-Default-checked disabling rule. Verify with a component/unit test asserting Natural is disabled and unchecked whenever Default is unchecked, and re-enabled when Default is checked again.
- [x] 5.3 Implement the tag multi-select as a removable-chip control, populated from the distinct `tags` values across the currently loaded library (recomputed when the library updates). Verify with a unit test asserting a newly tagged monomer's tag appears as a selectable option, and that removing the only monomer carrying a tag removes it from the options on the next library update.
- [x] 5.4 Implement the "Properties assigned" multi-select (HELM/BILN/IDT/AxoLabs alias, modification type) and the "Attachment points" multi-select + contains/only toggle. Verify with `verify-ketcher` exercising both controls against a known monomer set and confirming the expected subset displays.
- [x] 5.5 Wire Apply filters / Reset to Default: Apply dispatches the draft state (4.1) and closes the panel; Reset immediately dispatches the all-defaults state and closes the panel, mirroring `PresetPhosphateFilterPopup.handleResetAll`. Verify with a unit test asserting the library's visible monomers/presets are unchanged until Apply is clicked, and return to the full set after Reset.
- [x] 5.6 Add/update locale strings in `packages/ketcher-macromolecules/src/locales/en/macromoleculesDialogs.json` for the new panel's labels (filter icon tooltip, section titles, "Apply filters", "Reset to Default", property-kind labels, contains/only toggle labels). Verify by confirming no hardcoded English strings remain in the new components (`t(...)` used throughout).

## 6. Fold in the existing presets phosphate filter

- [x] 6.1 Move the 5′-phosphate/3′-phosphate/no-phosphate controls into the new filter panel, reusing `selectPresetPhosphateFilter`/`setPresetPhosphateFilter` unchanged, and remove the standalone trigger/popup usage from `RnaElementsAccordionView.tsx`/`RnaElementsTabsView.tsx` (keep or repurpose `PresetPhosphateFilterPopup`'s JSX inside the new panel rather than as its own popup). Verify with `verify-ketcher`: the RNA tab's presets section no longer shows its own filter trigger, and the phosphate options are present in the unified panel and still filter presets correctly.

## 7. Documentation

- [ ] 7.1 Update `packages/ketcher-core/docs/` (or other public API reference text) to note that `tags` is a recognized optional field on monomer/preset templates passed to `updateMonomersLibrary`/`replaceMonomersLibrary`. Verify by confirming the field appears in the regenerated/updated docs.
  - Deferred: the committed docs tree predates the macromolecules type system entirely (none of `MonomerItemType`/`IKetMonomerTemplate`/`IKetMonomerGroupTemplate`/`IRnaPreset` are documented there) and uses an older `typedoc-plugin-markdown` layout than the installed version produces, so a scoped `tags`-only edit isn't achievable without first regenerating the whole tree (a ~105-file, unrelated diff) or hand-authoring several missing pages/categories from scratch. Tracked separately: https://github.com/epam/ketcher/issues/13171.

## 8. Post-review fix: missing Custom library checkbox

Re-checked against the actual text of epam/ketcher#12607 (tasks 3/4/5 above were implemented against the proposal's own paraphrase, which had dropped the **Custom** checkbox as "implicit"). The issue defines four explicit origin groups — Default, Natural (child of Default), Custom, Recent (child of **Custom**, not Default) — combined with **AND**, not OR, with an explicit worked example showing Default+Custom together yields an empty result.

- [x] 8.1 Add a **Custom library** checkbox (`customLibrary: boolean`) to `MonomerLibraryFilterState` (`state/library/monomerLibraryFilterState.ts`) and the filterable-item shape (`isCustomLibrary` in `monomerLibraryFilterPredicate.ts`), derived as `!isDefaultLibrary` for both monomers and presets.
- [x] 8.2 Change `matchesOriginFilter` from OR- to AND-combination across all four origin checkboxes, per issue requirement 1.1/1.2.
- [x] 8.3 Gate **Recently created** behind **Custom library** in the filter panel UI (disabled/unchecked unless Custom library is checked), mirroring the existing Natural/Default relationship, and add the missing "Origin" section title above the origin checkboxes (locale key `filterOriginSectionTitle` existed but was unused).
- [x] 8.4 Add the `filterOriginCustomLibrary` locale key (en/es/zh-CN) and update unit tests (`monomerLibraryFilterPredicate.test.ts`, `MonomerLibraryFilterPanel.test.tsx`, `librarySlice.test.ts`) for the new checkbox and AND semantics.
- [x] 8.5 Update `proposal.md`, `design.md`, `specs/macromolecules/spec.md`, and the draft `memory-bank/` deltas in this change folder to describe four origin checkboxes with AND semantics instead of three with OR.

## 9. Post-review fix: two bundled monomers failed to match Default library

With no custom monomers in `localStorage`, checking **Custom library** alone still showed Cy55 (CHEM) and InvdG (RNA, under Nucleotides). Root cause: two templates in the bundled `packages/ketcher-core/src/application/editor/data/monomers.ket` had an `id` field that didn't match the `monomerTemplate-` key they were stored under (`Cy55___Cy55 dye` vs. key `...Cy55___Cy5.5 dye`; `InvdG___3Inverted dG` vs. key `...InvdG___Inverted dG`) - a pre-existing data bug, invisible before this change because nothing previously compared a monomer's recomputed ref against the snapshot by strict key lookup. `getMonomerTemplateReferenceFromMonomerItem` recomputes the ref from `props.id`, so for these two it produced a ref absent from `defaultMonomersLibraryParsedJsonSnapshot`, making them look custom (and silently broke `isEditedDefaultMonomer`/`canDefaultMonomerSatisfyPresets`, which key off the same ref, for the same two monomers).

- [x] 9.1 Correct the two `id` fields in `monomers.ket` to match their storage key (confirmed via a script scanning every `monomerTemplate`/`monomerGroupTemplate` entry that these were the only two mismatches in the bundled file).
- [x] 9.2 Add a regression test (`monomerLibraryDefaultOrigin.test.ts`) asserting every bundled, non-ambiguous monomer matches `isMonomerItemInDefaultLibrary`, so a future data edit reintroducing this mismatch fails a unit test rather than only being visible through the Custom library filter.

## 10. Post-review fix: Natural monomers matched ambiguous monomers via their components

`selectFilteredMonomers`'s ambiguous-monomer handling let an ambiguous (variant) monomer like "X" or "B" match any dimension, including Natural, whenever at least one of its component monomers matched - an "any component matches" convention that makes sense for tags/properties/attachment points/other origin dimensions, but not for Natural: an ambiguous monomer represents a mix of possible underlying monomers, not a single natural analogue, so it should never be shown when the user has asked specifically for natural monomers.

- [x] 10.1 Short-circuit `selectFilteredMonomers` (`state/library/librarySlice.ts`) to exclude an ambiguous monomer outright when `naturalMonomers` is checked, instead of falling back to the any-component-matches rule. Verified with a unit test: an ambiguous monomer built entirely from natural components is excluded when Natural monomers is checked, and still shown when it is not.
- [x] 10.2 Update `specs/macromolecules/spec.md` (Natural monomers requirement) and `design.md` to document this exclusion.

## 11. Post-review fix: Tags control shown even when the library has no tags

The Tags multi-select rendered unconditionally, opening to an "No tags in the current library" empty message when the loaded library carried no tags - noise for the common case of a library with no tagged monomers/presets.

- [x] 11.1 Hide the Tags section title and multi-select entirely in `MonomerLibraryFilterPanel.tsx` when `availableTags` is empty (library has no monomers/presets with tags), rather than rendering an openable-but-empty dropdown.
- [x] 11.2 Add the Tags control's missing visible section title (the `filterTagsSectionTitle` locale key existed but was only used as an `aria-label`), matching the other sections (Attachment points, Properties assigned, Phosphate position).
- [x] 11.3 Remove the now-dead "empty options" branch and `emptyMessage` prop from `FilterMultiSelectDropdown` (unreachable once the only caller that could pass empty options - Tags - is hidden instead), its `EmptyTagsMessage` styled component, and the now-unused `filterTagsEmpty` locale key (en/es/zh-CN).
- [x] 11.4 Update `specs/macromolecules/spec.md` (Filtering by monomer tag requirement) and add unit tests asserting the Tags control is absent with no tags and present once a tagged monomer is loaded.

## 12. Post-review fix: checkbox layout, panel width, and Origin ungrouped

Three UI-only follow-ups to the filter panel, requested after visual review:

- [x] 12.1 Narrow `FilterPopup` from 260px to 240px.
- [x] 12.2 Move every checkbox (Origin, Phosphate position, and each option inside `FilterMultiSelectDropdown`'s open menu) to the row's right edge, with its label on the left - `FilterPopupOption` gained `justify-content: space-between` and a symmetric `margin-inline-end`; the checkbox input (and its adjacent `<span>`, needed for the `& + span` checked-state selector) moved last in the JSX instead of first.
- [x] 12.3 Reversed 8.3's "Origin" section title addition: the Origin checkboxes are no longer visually grouped under a header. Removed the `FilterSectionTitle` above them, removed their left indent (`FilterPopupOption` gained a `noIndent` prop, applied only to the four Origin checkboxes so Phosphate position and the dropdown-menu options keep their existing indent), and removed the now-unused `filterOriginSectionTitle` locale key (en/es/zh-CN).
- [x] 12.4 Reversed 11.2's Tags section title addition the same way: removed the `FilterSectionTitle` above the Tags dropdown (kept `filterTagsSectionTitle` as the control's `aria-label` only, so the key stays used), and updated the two filter-panel tests that had asserted the visible "Tags" text.
- [x] 12.5 Fixed an uneven gap inside an open `FilterMultiSelectDropdown` menu (e.g. Properties assigned): `FilterPopupOption`'s per-option `margin-top: 10px` stacked with `DropdownMenu`'s own top padding on the first option, making the gap above it roughly twice the gap below the last option. `DropdownMenu` now zeroes `margin-top` on its first `label` child. First attempt used an Emotion component selector (`${FilterPopupOption}:first-of-type`), which threw at runtime ("Component selectors can only be used in conjunction with @emotion/babel-plugin...", blanking the whole app) since this codebase's Emotion setup has no component-selector transform configured; replaced with a plain tag selector (`& > label:first-of-type`), which needs no such plugin.
- [x] 12.6 Checkbox labels (`FilterPopupOption`, shared by Origin, Phosphate position, and every open dropdown menu's options) and section titles (`FilterSectionTitle`, above Attachment points/Properties assigned/Phosphate position) were 12px/11px and the titles were semi-bold (600); both now render at 14px, normal weight (400), per visual review.
- [x] 12.7 The panel's own header title ("Filter library", `FilterPopupHeaderTitle`) was 13px/semi-bold (600); now 14px/bold (700), per visual review.
- [x] 12.8 A disabled checkbox row (Natural monomers until Default library is checked, Recently created until Custom library is checked) dimmed its label text along with the checkbox, since `opacity: 0.5` was set on the whole `FilterPopupOption`. Moved the dimming to just the checkbox's visual `span` (`StyledCheckboxInput`'s `&:disabled + span`), so a disabled row's label reads like any other title and only the checkbox itself looks disabled.
- [x] 12.9 Corrected 12.6: `FilterSectionTitle` (the "Attachment points"/"Properties assigned"/"Phosphate position" titles) stays at 14px but is medium weight (500), not normal (400); checkbox labels (`FilterPopupOption`) stay at 14px/400 as 12.6 left them.
- [x] 12.10 `FilterPopupBody`'s padding was `4px 8px 8px` (asymmetric top/bottom); set to `8px 12px` per visual review.
- [x] 12.11 Same fix as 12.5, now for the main panel body: the first row ("Default library") had `FilterPopupOption`'s `margin-top: 10px` stacking with `FilterPopupBody`'s own top padding. `FilterPopupBody` now zeroes `margin-top` on its first `label` child, same `& > label:first-of-type` pattern as `DropdownMenu`.
- [x] 12.12 Added an `#e1e5ea` `FilterPopupSeparator` (`margin: 8px 0`, was `8px 0 4px`) between each section: Origin / Tags (when shown) / Attachment points / Properties assigned / Phosphate position, in addition to the one that already preceded the Reset/Apply actions row.
- [x] 12.13 Fixed 12.12: the gap below a separator looked much bigger than 8px, and the thin line itself was easy to miss in it - the element right after a separator (a `FilterPopupOption` or a `FilterSectionTitle`/`DropdownWrapper` div) has its own `margin-top`, which stacked with the separator's `margin-bottom`. `FilterPopupBody` now zeroes `margin-top` on whatever immediately follows an `hr` (`& > hr + label, & > hr + div`).
- [x] 12.14 Fixed 12.12 sandwiching the optional Tags dropdown between two separators (one right after Origin, one right after Tags) instead of one, per design. The Tags dropdown (when the library has tags) now sits directly after the Origin checkboxes with no separator before it, and the single separator moved to right after it (or right after Origin, when there are no tags). Also added `flex-shrink: 0` to `FilterPopupSeparator` as a defensive guard against the panel's flex column collapsing a 1px divider under height pressure.
- [x] 12.15 `DropdownTrigger`'s `min-height` was 26px; set to 34px per visual review.
- [x] 12.16 `FilterSectionTitle`'s color (`theme.ketcher.color.text.light`) was lighter than intended; set to a literal `#333333` per visual review.
- [x] 12.17 The Reset/Apply row lived inside `FilterPopupBody`, so it would scroll away with the filter list instead of staying visible as a footer. Moved it (with its preceding separator) into a new `FilterPopupFooter`, a sibling of `FilterPopupBody` and outside its `overflow-y: auto`; gave `FilterPopupBody` `flex: 1; min-height: 0` so it still fills the remaining space between the header and this footer and scrolls internally. Not exercised with real overflow (the panel's content fits under 70vh at the viewport sizes tested), but it's the standard header/scrollable-body/pinned-footer flex pattern.
- [x] 12.18 Fixed 12.17: a fixed `max-height: 70vh` on `FilterPopup` reserved 30% of the viewport unconditionally, cutting content off (mid-"Phosphate position") with ~150-200px of unused space still below the panel, regardless of `FilterPopupBody`'s flex properties (tried both `flex: 1` and `flex: 1 1 auto` - same result, since the problem wasn't flex-grow/shrink at all). `MonomerLibraryFilterPanel` now measures, via a `useLayoutEffect` on the existing `popupRef` plus a `resize` listener, the actual gap from the panel's anchored top to the viewport bottom (minus a 16px margin) and applies it as an inline `style={{ maxHeight }}` on `FilterPopup`, which wins over the CSS `max-height: 70vh` fallback by specificity. Verified both that a panel with room to spare now shows its full content flush to the window edge, and that a genuinely too-short window still scrolls `FilterPopupBody` while `FilterPopupFooter` stays pinned and visible.
- [x] 12.19 `DropdownChip` (the removable chips for selected Attachment points/Properties assigned/Tags values) had no explicit height (padding-only, `#e1e5ea` background); set `height: 26px`, `background-color: #f3f8f9`, and explicit `text-transform: none`/`font-weight: 400` per visual review.
- [x] 12.20 Shortened the `applyFilters` locale string ("Apply filters" / "Aplicar filtros" / "应用筛选") to just "Apply" / "Aplicar" / "应用" in en/es/zh-CN.

## 13. Post-review fix: Attachment points didn't match issue #12607 requirement 4

Re-checked the "Attachment points" control against the actual text of epam/ketcher#12607 requirement 4. Two gaps:

- 4.1 lists **R1 (terminal)**/**R2 (terminal)** as two of the selectable options themselves ("filter for monomers that contain only one AP (R1 or R2)"), not a description of what the existing contains/only toggle already does with a lone R1/R2 selection - a caller driving the panel has no way to discover that hidden equivalence, and the options didn't exist at all.
- 4.2 ("the maximum amount of Rn corresponds to the highest number AP in the library... for a non-custom library, the list should stop at R6") was violated outright: `ATTACHMENT_POINT_OPTIONS` was a hardcoded `R1`-`R8` array regardless of what the loaded library actually contained.

- [x] 13.1 Add a fixed two-entry `AttachmentPointTerminalOption` ('R1_TERMINAL'/'R2_TERMINAL') alongside `AttachmentPointName` in the attachment-points selection type (`AttachmentPointFilterOption`, `state/library/monomerLibraryFilterState.ts`). Each terminal option matches a monomer whose attachment-point set has exactly one member, equal to R1 (or R2) - independent of the contains/only toggle, which continues to govern only the plain Rn selections selected alongside them.
- [x] 13.2 Add `selectAvailableAttachmentPointNames` (`state/library/librarySlice.ts`), scanning every loaded monomer's `attachmentPoints` (ambiguous monomers via each component) the same way `selectAvailableMonomerTags` scans for tags, returning only the Rn names actually present, sorted R1..Rmax. Replace the panel's hardcoded `ATTACHMENT_POINT_OPTIONS` with terminal options followed by this dynamic list.
- [x] 13.3 Update `matchesAttachmentPointsFilter` (`state/library/monomerLibraryFilterPredicate.ts`) to check terminal options (exact single-member match) ANDed with the existing contains/only check over the remaining plain Rn selections.
- [x] 13.4 Add the `filterAttachmentPointR1Terminal`/`filterAttachmentPointR2Terminal` locale keys (en/es/zh-CN) and unit tests (`monomerLibraryFilterPredicate.test.ts` for the terminal predicate and its AND-combination with plain Rn/another terminal option; `librarySlice.test.ts` for `selectAvailableAttachmentPointNames`).
- [x] 13.5 Update `proposal.md`, `design.md`, and `specs/macromolecules/spec.md` to describe the terminal options and the library-bounded Rn range instead of a fixed R1-R8 contains/only-only control.

## 14. Post-review fix: remove the attachment-points contains/only toggle and the Custom library checkbox

Direct product feedback after requirement 13's R1 (terminal)/R2 (terminal) options shipped:

- The attachment-points contains/only toggle is no longer needed now that R1 (terminal)/R2 (terminal) exist as explicit options - a plain Rn selection should simply mean "contains" (superset match), with no separate "only exactly these" mode.
- The **Custom library** checkbox (added in task 8) should be removed from the Origin section of the common filter panel entirely.

- [x] 14.1 Remove `AttachmentPointsFilterMode`/`attachmentPoints.mode` from `MonomerLibraryFilterState` (`state/library/monomerLibraryFilterState.ts`); `matchesAttachmentPointsFilter` (`monomerLibraryFilterPredicate.ts`) now treats every plain Rn selection as "contains" unconditionally.
- [x] 14.2 Remove the contains/only `ToggleGroup`/`ToggleButton` UI from the Attachment points dropdown in `MonomerLibraryFilterPanel.tsx`, the now-unused `menuHeader` prop on `FilterMultiSelectDropdown`, the `ToggleGroup`/`ToggleButton` styled components (`styles.ts`), and the `filterAttachmentPointsContains`/`filterAttachmentPointsOnly` locale keys (en/es/zh-CN).
- [x] 14.3 Remove `customLibrary`/`isCustomLibrary` from `MonomerLibraryFilterState` and `MonomerLibraryFilterableItem`; `matchesOriginFilter` drops the Custom-library check. Remove the **Custom library** checkbox from `MonomerLibraryFilterPanel.tsx` and the `filterOriginCustomLibrary` locale key (en/es/zh-CN).
- [x] 14.4 Re-gate **Recently created**: since there is no longer a Custom library checkbox to require checked, gate it on **Default library being unchecked** instead (checking Default library disables and clears Recently created; unchecking Default library re-enables it) - the same underlying "not bundled with Ketcher" condition, expressed without a fourth checkbox.
- [x] 14.5 Update unit tests (`monomerLibraryFilterPredicate.test.ts`, `MonomerLibraryFilterPanel.test.tsx`, `librarySlice.test.ts`) for the removed mode and checkbox, and the new Default-library-unchecked gating for Recently created.
- [x] 14.6 Update `proposal.md`, `design.md`, `specs/macromolecules/spec.md`, and the draft `memory-bank/modules/monomer-library.md` delta to describe three origin checkboxes and a contains-only attachment-points control.

## Workflow follow-up

- Run `npm run test:types` and each affected package's `npm run test:unit` before requesting review.
- Run `verify-ketcher` for the filter panel end-to-end (origin checkboxes, tags, properties, attachment points, phosphate, Apply/Reset) and put its result in the PR under "Verified in the app".
- Ask the user before writing any new Playwright E2E specs for this panel, per `AGENTS.md`'s E2E rule.
- Archive the change with `openspec archive monomer-library-filtering --skip-specs` once review passes, folding the deltas into the memory bank as listed below.

## Memory Bank (at archive)

- `.memory-bank/features/macromolecules.md` — fold in this change's `specs/macromolecules/spec.md` delta (filter library panel, origin/tag/property/attachment-point filtering, AND/Apply/Reset semantics, and the presets phosphate filter's relocation into the unified panel).
- `.memory-bank/modules/monomer-library.md` — fold in the delta drafted at `memory-bank/modules/monomer-library.md` in this change folder (Library UI panel description, origin-derivation mechanics, assumptions).
- `.memory-bank/formats/ket-2.0-specification.md` — fold in the delta drafted at `memory-bank/formats/ket-2.0-specification.md` in this change folder (new `tags` field on Monomer Template and Monomer Group Template properties).
- `.memory-bank/glossary.md` — fold in the delta drafted at `memory-bank/glossary.md` in this change folder ("Monomer Tag", "Library Origin (filter)").
- No change expected to `.memory-bank/modules/ketcher-core.md` or `.memory-bank/modules/ketcher-macromolecules.md` — neither adds a new public `Ketcher` facade method or changes their existing high-level "Key Files" rows in a way that goes stale. No change expected to `domain.md`, `invariants.md`, or a new ADR — this change plugs a new optional field and derived UI filtering into existing domain concepts rather than introducing new entities or non-negotiable rules. Re-check all of this against the actual diff at archive time, as the config requires.
