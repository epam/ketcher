## Loading, caching & merging — append to "Custom libraries" bullet

A monomer or RNA preset (monomer-group) template may also carry an optional `tags: string[]`, free-form labels a caller attaches when loading/updating the library; the merge/upsert path preserves them like any other template field (e.g. `modificationTypes`). They are not interpreted by the load pipeline itself — only surfaced as filter options in the library UI panel (see below).

## Library UI panel — append

- **Filter library panel**: opened from a filter icon next to the search input, alongside the existing search/hide-toggle/tabs row. Offers four origin checkboxes (Default library, Natural monomers — enabled only while Default library is checked, Custom library, Recently created — enabled only while Custom library is checked), a tag multi-select (populated from the distinct `tags` present across the currently loaded library), a properties-assigned multi-select (HELM/BILN/IDT/AxoLabs alias presence, modification-type presence), an attachment-points multi-select with a contains/only toggle, and the RNA tab's 5′/3′/no-phosphate preset filter (moved here from its own popup). Every dimension combines with AND, including the four origin checkboxes among themselves (checking both Default library and Custom library together empties the result, since the two are mutually exclusive); changes apply only on "Apply filters," and "Reset to Default" immediately clears every control and any applied filter.
- **Origin derivation, no new per-monomer flag**: Default = present in the pristine default-library snapshot (same snapshot `revertMonomerToDefault` uses), matched by template id/ref; Custom = "not Default," computed as the complement at filter time rather than a stored flag. Natural = Default monomers/presets that are not a modification of their natural analogue, reusing `BaseMonomer.isModification`'s rule (extracted as a pure, template-level helper) rather than a second classifier. Recently created = the subset of Custom library monomers/presets added during the current `CoreEditor` instance's lifetime, tracked as new in-memory, non-persisted state distinct from the persisted-update replay path described above.

## Assumptions & constraints — append

- The Recently-created set is scoped per `CoreEditor` instance and is never persisted; it does not survive a page reload and is independent of `SettingsManager.monomerLibraryUpdates`'s persisted-update replay.
- `tags` is caller-defined and unvalidated beyond being a string array; Ketcher does not assign meaning to any particular tag value.
