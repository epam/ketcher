# Spec Delta

## ADDED Requirements

### Requirement: Filter library panel

The monomer library SHALL provide a filter icon next to the search bar, on every library tab (Favorites, Peptides, RNA, CHEM), that opens a "Filter library" panel containing origin checkboxes, a tag multi-select, a properties-assigned multi-select, an attachment-points control, and Apply/Reset actions.

#### Scenario: Opening the filter panel

- **WHEN** the user clicks the filter icon next to the monomer library search bar
- **THEN** the "Filter library" panel opens, showing the current filter state and an Apply/Reset action pair

### Requirement: Filtering to the default library

The filter panel SHALL offer a **Default library** checkbox, defaulting to unchecked, that matches monomers/presets bundled with Ketcher.

#### Scenario: Filtering to the default library

- **WHEN** the user checks **Default library** and clicks **Apply filters**
- **THEN** the library shows only monomers/presets bundled with Ketcher, excluding any added only through a custom-library call

### Requirement: Filtering to natural monomers

The filter panel SHALL offer a **Natural monomers** checkbox, defaulting to unchecked, that matches the subset of **Default library** monomers/presets that are not a modification of their natural analogue. It is only selectable while **Default library** is checked. An ambiguous (variant) monomer, such as "X" or "B", SHALL never match **Natural monomers**, even when one or more of its component monomers would individually match, since it represents a mix of options rather than a single natural analogue.

#### Scenario: Natural monomers requires Default library

- **WHEN** the user has not checked **Default library**
- **THEN** the **Natural monomers** checkbox is disabled and unchecked

#### Scenario: Natural monomers excludes ambiguous monomers

- **WHEN** the user checks **Natural monomers** and clicks **Apply filters**
- **THEN** the library excludes every ambiguous (variant) monomer, regardless of whether any of its component monomers is natural

### Requirement: Filtering to the custom library

The filter panel SHALL offer a **Custom library** checkbox, defaulting to unchecked, that matches monomers/presets saved to the user's library that are not bundled with Ketcher, i.e. every monomer/preset added through `updateMonomersLibrary`/`replaceMonomersLibrary` or the Monomer Creation Wizard — the complement of **Default library**.

#### Scenario: Filtering to the custom library

- **WHEN** a host application adds a monomer through the library-update API, the user checks **Custom library**, and clicks **Apply filters**
- **THEN** the library shows only monomers/presets not bundled with Ketcher, including the one just added

### Requirement: Filtering to recently created monomers

The filter panel SHALL offer a **Recently created** checkbox, defaulting to unchecked, that matches the subset of **Custom library** monomers/presets added to the library during the current session. It is only selectable while **Custom library** is checked.

#### Scenario: Recently created requires Custom library

- **WHEN** the user has not checked **Custom library**
- **THEN** the **Recently created** checkbox is disabled and unchecked

#### Scenario: Filtering to recently created monomers

- **WHEN** a host application adds new monomers to the library during the current session, the user checks **Custom library** and **Recently created**, and clicks **Apply filters**
- **THEN** the library shows only the monomers/presets added during the current session

### Requirement: Filtering by monomer tag

A monomer or preset template MAY carry an optional set of free-form tags, settable through the existing library-update APIs. The filter panel SHALL offer a removable-chip multi-select populated with every distinct tag present across the currently loaded library, matching a monomer/preset when it carries at least one of the selected tags. The Tags control (its section title and multi-select) SHALL NOT be rendered at all when the currently loaded library carries no tags.

#### Scenario: Tags control is hidden when the library has no tags

- **WHEN** the currently loaded library has no monomer or preset carrying any tag
- **THEN** the filter panel does not show a Tags section or control

#### Scenario: A tagged monomer appears in the tag filter's options

- **WHEN** a host application adds a monomer carrying the tag `"My Library"` to the library
- **THEN** the Tags control appears in the filter panel, and `"My Library"` appears as a selectable chip in its multi-select

#### Scenario: Filtering by one or more tags

- **WHEN** the user selects one or more tags in the multi-select and clicks **Apply filters**
- **THEN** the library shows only monomers/presets carrying at least one of the selected tags

### Requirement: Filtering by assigned property

The filter panel SHALL offer a multi-select of property kinds — HELM alias, BILN alias, IDT alias, AxoLabs alias, and modification type — matching a monomer/preset when it has a non-empty value for every selected kind.

#### Scenario: Filtering to monomers with an IDT alias

- **WHEN** the user selects "IDT alias" in the properties-assigned multi-select and clicks **Apply filters**
- **THEN** the library shows only monomers/presets that have a non-empty IDT alias

#### Scenario: Selecting multiple property kinds narrows the result

- **WHEN** the user selects both "IDT alias" and "Modification type" and clicks **Apply filters**
- **THEN** the library shows only monomers/presets that have both a non-empty IDT alias and at least one modification type

### Requirement: Filtering by attachment points

The filter panel SHALL offer a multi-select of attachment point options: two fixed **R1 (terminal)**/**R2 (terminal)** options first, then the plain Rn names (R1, R2, R3, ...) actually present across the currently loaded monomers, up to the highest Rn any loaded monomer has — not a fixed R1-R8 list, so a library that only goes up to R6 (the bundled default library) offers no R7/R8 option. The plain Rn names combine with a two-way toggle — **contains** (default) and **only**: **contains** matches a monomer whose attachment points are a superset of the selected plain names; **only** matches a monomer whose attachment points are exactly the selected plain names. **R1 (terminal)**/**R2 (terminal)** are independent of that toggle: each matches a monomer whose entire attachment-point set is exactly that one point (R1 or R2 and nothing else). Every selected option (terminal or plain) ANDs with every other.

#### Scenario: Options are bounded to the loaded library's Rn range

- **WHEN** the default library (which goes up to R6) is loaded and the user opens the attachment-points multi-select
- **THEN** the list offers R1 (terminal), R2 (terminal), R1, R2, R3, R4, R5, and R6, with no R7 or R8 option
- **WHEN** a custom monomer with an R7 attachment point is then added to the library
- **THEN** R7 becomes available in the list

#### Scenario: Filtering to monomers that contain specific attachment points

- **WHEN** the user selects R1 and R2 in the attachment-points multi-select, leaves the toggle on **contains**, and clicks **Apply filters**
- **THEN** the library shows monomers/presets whose attachment points include at least R1 and R2, including ones with additional attachment points

#### Scenario: Filtering to monomers with only specific attachment points

- **WHEN** the user selects R1 and R2 in the attachment-points multi-select, sets the toggle to **only**, and clicks **Apply filters**
- **THEN** the library shows monomers/presets whose attachment points are exactly R1 and R2, excluding any with additional attachment points

#### Scenario: Filtering to terminal (single-AP) monomers

- **WHEN** the user selects **R1 (terminal)** in the attachment-points multi-select and clicks **Apply filters**
- **THEN** the library shows only monomers whose entire attachment-point set is exactly R1, excluding any monomer that also has R2 or any other point
- **WHEN** the user instead selects both **R1 (terminal)** and **R2 (terminal)** together and clicks **Apply filters**
- **THEN** the library shows no monomers, since no monomer's attachment-point set can be exactly R1 and exactly R2 at once

### Requirement: Filters combine with AND and apply on demand

Every selected filter dimension (origin, tags, properties assigned, attachment points) SHALL combine with logical AND, including the four origin checkboxes among themselves (**Default library**, **Natural monomers**, **Custom library**, **Recently created** each narrow the result further when checked, rather than widening it). The library SHALL continue showing the previously applied filter result until the user clicks **Apply filters** in the panel; clicking **Reset to Default** SHALL immediately return every control to its default (no filters) state and clear any previously applied filter.

#### Scenario: Multiple filter dimensions combine with AND

- **WHEN** the user checks **Natural monomers**, selects "IDT alias" under properties assigned, and clicks **Apply filters**
- **THEN** the library shows only monomers/presets that are both natural and have a non-empty IDT alias

#### Scenario: Checking mutually exclusive origin checkboxes empties the result

- **WHEN** the user checks both **Default library** and **Custom library** and clicks **Apply filters**
- **THEN** the library shows no monomers/presets, since no monomer/preset is both bundled with Ketcher and not bundled with Ketcher

#### Scenario: Changing a control does not filter until Apply is clicked

- **WHEN** the user checks a filter checkbox but does not click **Apply filters**
- **THEN** the library's displayed monomers/presets are unchanged

#### Scenario: Reset to Default clears every control and any applied filter

- **WHEN** the user clicks **Reset to Default**
- **THEN** every control in the filter panel returns to its default state and the library shows every monomer/preset, same as if no filter had ever been applied

### Requirement: Preset phosphate filtering moves into the unified filter panel

The presets-only 5′-phosphate / 3′-phosphate / no-phosphate filter SHALL be part of the "Filter library" panel described above instead of a separate popup anchored to the RNA tab's presets section, and SHALL combine with every other filter dimension using the same AND/Apply/Reset rules.

#### Scenario: Phosphate filter is reachable from the unified panel

- **WHEN** the user opens the "Filter library" panel from the RNA tab
- **THEN** the 5′-phosphate / 3′-phosphate / no-phosphate options are present in that panel, and no separate phosphate-filter trigger remains on the presets section
