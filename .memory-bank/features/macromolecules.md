# Macromolecules (Polymers)

## Purpose

Beyond small molecules, users work with biopolymers — peptides and nucleic acids built from monomers. Ketcher's macromolecules mode lets users assemble, view, and edit these polymers at monomer granularity and as sequences, create antisense strands, compute polymer properties, and bridge to molecules mode.

## Requirements

### Requirement: Center small molecules within Snake layout rows

In Snake mode, the system SHALL vertically center all small molecules in each molecule row on the horizontal axis through the center of the tallest molecule's bounding box. This SHALL apply to connected and unconnected small molecules. When the ruler causes wrapping, each resulting row SHALL use its own tallest molecule while retaining the space reserved for that row.

#### Scenario: Align molecules of different heights

- **WHEN** small molecules with different bounding-box heights occupy the same Snake layout row
- **THEN** their bounding-box centers share a vertical coordinate
- **AND** the tallest molecule retains its vertical placement

#### Scenario: Wrap the tallest molecule onto another row

- **WHEN** the ruler moves the tallest molecule to the next molecule row
- **THEN** each row aligns its molecules using the tallest bounding box remaining in that row

Monomers connect through defined attachment points, sequences render as single-letter codes, and layout modes present the same chemistry differently.

### Requirement: Macromolecules editing disabled by integrator

The system SHALL ensure that, when an integrator disables macromolecules editing, the mode switcher is hidden and the macromolecules editor is not loaded; and the micromolecules editor initializes and reports readiness normally; and monomer-creation entry points are unavailable; and sequence API requests reject with a clear unavailable-editor error.

#### Scenario: Macromolecules editing disabled by integrator

- **WHEN** an integrator disables macromolecules editing
- **THEN** the mode switcher is hidden and the macromolecules editor is not loaded
- **AND** the micromolecules editor initializes and reports readiness normally
- **AND** monomer-creation entry points are unavailable
- **AND** sequence API requests reject with a clear unavailable-editor error

### Requirement: Editing an attachment point in the monomer creation wizard

The system SHALL ensure that the dialog prefers a position above the attachment atom, leaving atom, and R-label without covering them; when space above is insufficient, it uses space below or to either side; and it follows the attachment point when the canvas is scrolled or zoomed; and its position is constrained to the visible canvas; when no non-overlapping placement fits, keeping the controls reachable takes priority.

#### Scenario: Editing an attachment point in the monomer creation wizard

- **WHEN** the user chooses _Edit connection point_ from an R-label's context menu
- **THEN** the dialog prefers a position above the attachment atom, leaving atom, and R-label without covering them; when space above is insufficient, it uses space below or to either side
- **AND** it follows the attachment point when the canvas is scrolled or zoomed
- **AND** its position is constrained to the visible canvas; when no non-overlapping placement fits, keeping the controls reachable takes priority

### Requirement: Default backbone connection

The system SHALL ensure that R1-R2 backbone connections are established automatically (e.g. a peptide bond between amino acids).

#### Scenario: Default backbone connection

- **WHEN** the user types or joins monomers within one sequence
- **THEN** R1-R2 backbone connections are established automatically (e.g. a peptide bond between amino acids)

### Requirement: Ambiguous bond prompts for attachment points

The system SHALL ensure that the _Select Attachment Points_ dialog opens so the user picks the exact points.

#### Scenario: Ambiguous bond prompts for attachment points

- **WHEN** the user connects two monomers for which no default bond applies
- **THEN** the _Select Attachment Points_ dialog opens so the user picks the exact points

### Requirement: Monomer replaced by dragged monomer (center proximity drop)

The system SHALL ensure that the canvas monomer shows the replacement-target visual state; no AP indicators appear; and releasing the drag replaces the canvas monomer at the same position with bonds re-established.

#### Scenario: Monomer replaced by dragged monomer (center proximity drop)

- **WHEN** the user drags a monomer from the library and the cursor comes within the replacement
  proximity threshold of a canvas monomer's center
- **THEN** the canvas monomer shows the replacement-target visual state; no AP indicators appear
- **AND** releasing the drag replaces the canvas monomer at the same position with bonds re-established

### Requirement: Preset replaces compatible canvas preset (center proximity drop)

The system SHALL ensure that the canvas preset is replaced in place with all compatible external bonds re-established; and during drag-over the entire preset is rendered with a replacement-target visual state.

#### Scenario: Preset replaces compatible canvas preset (center proximity drop)

- **WHEN** the user drags a preset from the library and releases it near any component monomer of a
  canvas preset with the same geometry (same components + same phosphate position)
- **THEN** the canvas preset is replaced in place with all compatible external bonds re-established
- **AND** during drag-over the entire preset is rendered with a replacement-target visual state

### Requirement: Preset replaces standalone monomer (center proximity drop)

The system SHALL ensure that the canvas monomer is replaced by the preset with the sugar at the original monomer's position.

#### Scenario: Preset replaces standalone monomer (center proximity drop)

- **WHEN** the user drags a preset from the library and releases it near a canvas monomer that is
  not part of a same-geometry preset
- **THEN** the canvas monomer is replaced by the preset with the sugar at the original monomer's position

### Requirement: Bond-deletion warning during replacement

The system SHALL ensure that a "Deletion of bonds" modal is shown before proceeding; Cancel aborts, Yes proceeds.

#### Scenario: Bond-deletion warning during replacement

- **WHEN** any bond of the original monomer or preset cannot be re-established on the replacement
- **THEN** a "Deletion of bonds" modal is shown before proceeding; Cancel aborts, Yes proceeds

### Requirement: Preset placed without bonding (open canvas drop) — unchanged

The system SHALL ensure that the monomer is placed at the drop position without any bond being created.

#### Scenario: Preset placed without bonding (open canvas drop) — unchanged

- **WHEN** the user drags a monomer from the library and releases it on an area of the canvas with no canvas monomer within the replacement proximity threshold and no monomer within 25 px of any free AP
- **THEN** the monomer is placed at the drop position without any bond being created

### Requirement: Monomer placed with bonding (proximity drop)

The system SHALL ensure that the monomer is placed and a polymer bond is established between the two monomers using default-bond rules; and if no default bond can be resolved and multiple APs are available, the _Select Attachment Points_ dialog opens.

#### Scenario: Monomer placed with bonding (proximity drop)

- **WHEN** the user drags a monomer from the library and releases it within 25 px of a free AP of a canvas monomer
- **THEN** the monomer is placed and a polymer bond is established between the two monomers using default-bond rules
- **AND** if no default bond can be resolved and multiple APs are available, the _Select Attachment Points_ dialog opens

### Requirement: Preset placed with bonding (proximity drop)

The system SHALL ensure that the preset is placed and a polymer bond is established between the resolved preset component and the canvas monomer.

#### Scenario: Preset placed with bonding (proximity drop)

- **WHEN** the user drags an RNA preset from the library and releases it within 25 px of a free AP of a canvas monomer
- **THEN** the preset is placed and a polymer bond is established between the resolved preset component and the canvas monomer

### Requirement: Sequence-mode modification indicators

The system SHALL ensure that a modified base shows a gray background, a modified sugar a black frame, and a modified phosphate a dot.

#### Scenario: Sequence-mode modification indicators

- **WHEN** a nucleic-acid sequence contains modified components
- **THEN** a modified base shows a gray background, a modified sugar a black frame, and a modified phosphate a dot

### Requirement: Creating an antisense strand

The system SHALL ensure that a complementary strand is added below with hydrogen bonds already established.

#### Scenario: Creating an antisense strand

- **WHEN** the user selects a sense chain and chooses _Create Antisense RNA/DNA Strand_
- **THEN** a complementary strand is added below with hydrogen bonds already established

### Requirement: Synced double-stranded editing

The system SHALL ensure that the complementary strand is updated to match; when the toggle is off, the other strand is left unchanged.

#### Scenario: Synced double-stranded editing

- **WHEN** the sync toggle is on and the user edits one strand of a double-stranded sequence
- **THEN** the complementary strand is updated to match; **WHEN** the toggle is off, the other strand is left unchanged

### Requirement: Snake-mode auto-layout

The system SHALL ensure that monomers and small molecules on the canvas are automatically laid out; entering flex mode applies no layout.

#### Scenario: Snake-mode auto-layout

- **WHEN** the user enters snake mode
- **THEN** monomers and small molecules on the canvas are automatically laid out; entering flex mode applies no layout

### Requirement: Chain enumeration

The system SHALL ensure that Ketcher numbers each eligible monomer sequentially along the chain, including a lone sugar-base-phosphate unit; and if no monomer in the chain satisfies that starting condition, no enumeration is shown.

#### Scenario: Chain enumeration

- **WHEN** a peptide chain forms, or an RNA/DNA sugar-phosphate chain starts from a sugar/phosphate that has no R1 attachment point, a free R1 attachment point, or an R1 occupied by a bond to another attachment point than R2
- **THEN** Ketcher numbers each eligible monomer sequentially along the chain, including a lone sugar-base-phosphate unit
- **AND** if no monomer in the chain satisfies that starting condition, no enumeration is shown

### Requirement: Creating a monomer from the macromolecule canvas

The system SHALL ensure that _Create monomer_ appears above _Delete_ in Flex, Snake, and Sequence modes; and choosing it temporarily opens the structure in the molecules-mode wizard without retaining the selected monomers' library attributes.

#### Scenario: Creating a monomer from the macromolecule canvas

- **WHEN** a selection contains one small molecule, or a connected combination of monomers and chemical structure
- **THEN** _Create monomer_ appears above _Delete_ in Flex, Snake, and Sequence modes
- **AND** choosing it temporarily opens the structure in the molecules-mode wizard without retaining the selected monomers' library attributes

### Requirement: Creating a monomer from a selection with S-groups

The system SHALL enable _Create monomer_ when the selection contains S-groups that are each fully selected and are not monomers, and SHALL load only their chemical structure into the monomer creation wizard, with abbreviations expanded.

#### Scenario: Selection holds a whole data S-group

- **WHEN** the selection contains every atom of a data S-group
- **THEN** _Create monomer_ is enabled
- **AND** the wizard opens the atoms and bonds without the data S-group

#### Scenario: Selection holds contracted abbreviations

- **WHEN** the selection contains a contracted functional-group or salt/solvent abbreviation
- **THEN** _Create monomer_ is enabled
- **AND** the wizard opens the abbreviation expanded into its atoms

#### Scenario: Selection holds part of an S-group

- **WHEN** the selection contains only some atoms of an S-group
- **THEN** _Create monomer_ is disabled

#### Scenario: Selection holds a monomer

- **WHEN** the selection contains a monomer
- **THEN** _Create monomer_ is disabled

### Requirement: Editing canvas monomers

The system SHALL ensure that _Edit Monomer_ and _Edit All [code] (count)_ appear above _Delete_; and hovering _Edit All_ highlights the affected instances; saving replaces those instances with the new library monomer; and both editing options remain visible but disabled for sequence symbols representing multiple monomers.

#### Scenario: Editing canvas monomers

- **WHEN** the user right-clicks a single monomer or a sequence symbol representing one monomer
- **THEN** _Edit Monomer_ and _Edit All [code] (count)_ appear above _Delete_
- **AND** hovering _Edit All_ highlights the affected instances; saving replaces those instances with the new library monomer
- **AND** both editing options remain visible but disabled for sequence symbols representing multiple monomers

### Requirement: Editing library monomers

The system SHALL ensure that _Edit_ loads the original attributes, while _Duplicate and Edit_ loads copied attributes with the existing copy suffix rules; and saving a duplicate adds a new library monomer without replacing the original canvas instances.

#### Scenario: Editing library monomers

- **WHEN** the user opens a non-ambiguous monomer card's three-dot menu
- **THEN** _Edit_ loads the original attributes, while _Duplicate and Edit_ loads copied attributes with the existing copy suffix rules
- **AND** saving a duplicate adds a new library monomer without replacing the original canvas instances

### Requirement: Reverting an edited library monomer to its default

The system SHALL ensure that a monomer card's three-dot menu offers _Revert to Default…_ only for a monomer that still shares its type and code with a bundled default monomer but whose content was since edited; choosing it restores that one library entry to the bundled version, leaving canvas instances and every other library entry untouched, closes the menu, and the option no longer appears for it afterward. If the monomer is on canvas and/or participates in a library preset the default version can still satisfy, a matching confirmation is shown first; if the default version is missing an attachment point the monomer currently has and it participates in a preset, reverting is blocked with an error instead, regardless of canvas presence.

#### Scenario: Reverting an edited library monomer to its default

- **WHEN** the user chooses _Revert to Default…_ for an edited default monomer
- **THEN** the library entry is restored to the bundled default version, canvas instances and other library entries are untouched, the menu closes, and _Revert to Default…_ no longer appears for it
- **AND** if the monomer is on canvas and/or participates in a satisfiable preset, a matching confirmation is shown before reverting
- **AND** if the default version cannot satisfy a preset the monomer participates in, reverting is blocked with an error instead, regardless of canvas presence

### Requirement: Returning from the monomer wizard

The system SHALL ensure that the previous Flex, Snake, or Sequence mode is restored; and discarding preserves the original canvas; saving canvas changes preserves Flex placement and lays out structured modes.

#### Scenario: Returning from the monomer wizard

- **WHEN** a wizard opened from macromolecules mode is saved or discarded
- **THEN** the previous Flex, Snake, or Sequence mode is restored
- **AND** discarding preserves the original canvas; saving canvas changes preserves Flex placement and lays out structured modes

### Requirement: Enumeration removed when a monomer leaves its preset chain

The system SHALL ensure that the base's enumeration number is cleared rather than left showing a stale value.

#### Scenario: Enumeration removed when a monomer leaves its preset chain

- **WHEN** the sugar and/or phosphate that made a base part of a numbered preset chain are deleted, leaving the base without a valid enumerable chain
- **THEN** the base's enumeration number is cleared rather than left showing a stale value

### Requirement: Hover previews near editor boundaries

The system SHALL ensure that its position is constrained to keep it visible within the editor (provided the preview fits the available area), even if it must overlap the target; and positioning works both at the page origin and in an offset popup; and canvas previews without interactive content allow pointer events to reach the canvas underneath.

#### Scenario: Hover previews near editor boundaries

- **WHEN** a monomer or bond preview does not fit on either preferred side of its target
- **THEN** its position is constrained to keep it visible within the editor (provided the preview fits the available area), even if it must overlap the target
- **AND** positioning works both at the page origin and in an offset popup
- **AND** canvas previews without interactive content allow pointer events to reach the canvas underneath

### Requirement: Grouping monomers without a natural analogue

The system SHALL group monomers with no defined natural analogue under `X` in the monomer library.

#### Scenario: Monomer without a natural analogue appears in the X group

- **WHEN** a monomer without a defined natural analogue is added to the library
- **THEN** it appears under the `X` group instead of the "No natural analogue" group

### Requirement: Atom display, font, and bond geometry settings apply in macromolecules mode

For atom-containing content rendered in macro mode (atomistic monomers, pasted small-molecule fragments), the system SHALL apply `carbonExplicitly`, `showCharge`, `showValence`, `showHydrogenLabels`, and `atomColoring` the same way micromolecules mode does, instead of deciding label visibility and coloring purely from chemistry state. The system SHALL apply `font`, `fontsz`, and `fontszsub` to that atom-label text (monomer symbol labels are unaffected), and SHALL apply `bondSpacing`, `bondThickness`, `stereoBondWidth`, and `hashSpacing` to bond rendering, converting each to pixels the same way micromolecules mode does. Every setting in this requirement SHALL redraw already-rendered atoms and bonds immediately when changed, without requiring an unrelated model change first.

#### Scenario: Atom display and bond geometry settings change macro rendering immediately

- **WHEN** any of these settings is changed while macro mode is active
- **THEN** rendered atoms and bonds in macro mode reflect the new setting immediately, matching micromolecules mode with the same setting

### Requirement: Bond length affects only real bonds in macromolecules mode

The `bondLength` setting SHALL apply only to real atom-to-atom bonds rendered inside macro content (atomistic monomers, pasted small-molecule fragments). It SHALL NOT affect the spacing between connected monomers, which has no equivalent concept in macro mode. This requirement is proposed but not yet implemented: macro's atom-to-atom bond length is still driven by a fixed internal scale, not by this setting.

### Requirement: Stereo-center colors, flag text, and auto-fade apply in macromolecules mode

The system SHALL use `colorOfAbsoluteCenters`, `colorOfAndCenters`, `colorOfOrCenters`, and `colorStereogenicCenters` to color stereo labels (and, per `colorStereogenicCenters`'s `BondsOnly`/`LabelsAndBonds` modes, stereo bonds) at chiral centers rendered in macro mode, and SHALL use `absFlagLabel`/`andFlagLabel`/`orFlagLabel`/`mixedFlagLabel` as the text of the corresponding stereo flags. When `autoFadeOfStereoLabels` is enabled, AND/OR stereo center labels SHALL fade the same way micromolecules mode does. A stereo-flag setting change SHALL redraw every already-rendered stereo flag immediately, and an atom-label redraw triggered by any setting change SHALL preserve that atom's stereo-center and CIP labels rather than removing them.

#### Scenario: Custom stereo colors and flag text shown in macro mode

- **WHEN** a stereo color or flag-label setting is changed while a stereo center or flag is rendered in macro mode
- **THEN** that center's label or the flag's text updates immediately to match, matching micromolecules mode with the same setting

### Requirement: Aromatic bond circle toggle applies in macromolecules mode

When `aromaticCircle` is disabled, the system SHALL render aromatic rings in macro mode using the existing non-circle bond rendering instead of drawing the convex aromatic circle.

#### Scenario: Aromatic circle disabled in macro mode

- **WHEN** `aromaticCircle` is disabled and an aromatic ring inside macro content is rendered
- **THEN** no aromatic circle is drawn for that ring, matching micromolecules mode with the same setting

### Requirement: Reset to Select Tool applies in macromolecules mode

When `resetToSelect` is enabled, the system SHALL switch the active macro tool back to the selection tool after placing a monomer or RNA preset, the same way micromolecules mode does. This does not yet cover completing a bond-placement action, which needs its own investigation.

#### Scenario: Tool resets to selection after placing a monomer in macro mode

- **WHEN** `resetToSelect` is enabled and the user completes placing a monomer or RNA preset in macro mode
- **THEN** the active tool switches back to the selection tool

### Requirement: Valence warnings shown in macromolecules mode

When `showValenceWarnings` is enabled, the system SHALL render a valence warning on atoms with invalid valence inside macro content, the same way micromolecules mode does, and SHALL show none when it is disabled.

#### Scenario: Valence warning shown on an invalid atom in macro mode

- **WHEN** `showValenceWarnings` is enabled and an atom with invalid valence is rendered inside macro content
- **THEN** a valence warning indicator is drawn on that atom; **WHEN** the setting is disabled, no indicator is drawn

### Requirement: Validation, calculation, and dearomatize-on-load settings apply to macro mode

Macro mode's property-calculation request SHALL include the user's `ignore-stereochemistry-errors`, `mass-skip-error-on-pseudoatoms`, `gross-formula-add-rsites`, `gross-formula-add-isotopes`, `valence-mode`, and `aromatize-skip-superatoms` settings, the same way micromolecules mode forwards them to structure-service calls. When `dearomatize-on-load` is enabled, structures loaded into macro mode SHALL be dearomatized on load. The macro Settings panel SHALL present `valence-mode` and `dearomatize-on-load` as enabled controls, since both have a real effect in macro mode.

#### Scenario: Calculation settings forwarded from macro mode

- **WHEN** one of these settings is enabled and the user requests macromolecule property calculation, or loads a structure into macro mode
- **THEN** the calculation or load behaves accordingly, matching micromolecules mode with the same setting

### Requirement: Reaction component margin size applies in macromolecules mode

The system SHALL forward the `reactionComponentMarginSize` setting to layout requests that place reaction components on the macro canvas, the same way micromolecules mode forwards it. This setting is shared across modes: changing it while macro mode is active and then triggering layout from micromolecules mode SHALL use the updated value, not only a value last changed through micromolecules mode's own Settings dialog.

#### Scenario: Reaction component margin set in macro mode applies to micro mode's own layout

- **WHEN** `reactionComponentMarginSize` is changed while macro mode is active and the user then switches to micromolecules mode and triggers layout
- **THEN** the layout request sent by micromolecules mode includes the updated margin value

### Requirement: Rotation step applies to macro mode's rotation handle

The system SHALL use the `rotationStep` setting as the snap increment when the user drags the rotation handle to rotate a macro-mode selection of two or more items, the same way micromolecules mode's rotate tool snaps to it (holding Ctrl bypasses snapping for free rotation in both modes).

#### Scenario: Custom rotation step snaps macro mode's rotation handle

- **WHEN** `rotationStep` is set to a custom value and the user drags the rotation handle over a macro-mode selection without holding Ctrl
- **THEN** the selection's rotation snaps to multiples of the custom value, matching micromolecules mode's rotate tool with the same setting

### Requirement: Settings without macro-mode meaning are disabled in macro mode

The Settings window SHALL disable, when macro mode is active, every control for a setting with no macro-mode effect: the 3D Viewer settings (`miewMode`, `miewTheme`, `miewAtomLabel`), the debug ID-overlay settings (`showAtomIds`, `showBondIds`, `showHalfBondIds`, `showLoopIds`), `smart-layout`, and `imageResolution`. Each disabled control SHALL show a tooltip explaining why it has no effect in macro mode, and SHALL re-enable when the user switches to micromolecules mode.

#### Scenario: Settings with no macro-mode effect are disabled with a tooltip

- **WHEN** the Settings window is open while macro mode is active
- **THEN** each of these controls is disabled and shows a tooltip explaining why; switching to micromolecules mode re-enables them

## User interaction

- **Mode switch** — the _Molecules/Macromolecules switcher_ enters macromolecules mode.
- **Integrator opt-out** — integrators can disable macromolecules editing. This hides the mode
  switcher and prevents the macromolecules editor from being loaded; the micromolecules editor
  remains usable.
- **Monomer library** — Favorites, Peptides, RNA, and CHEM tabs; search by name, symbol, or IDT alias; hover a card for a preview. The _RNA Builder_ creates sugar-base-phosphate presets, and a _Monomer Creation Wizard_ (`Ctrl+M`) (available through molecules mode when macromolecules editing is enabled) defines custom monomers/presets with attachment points. Macromolecule canvas context menus and non-ambiguous library cards also provide wizard entry points.
  - Exact `-` and `_` searches match only the short name displayed on monomer and RNA preset cards, avoiding matches from internal alias or metadata fields.
- **Layout modes** — the _modes switcher_ toggles **Sequence** (single-letter, text-editor-like), **Snake** (auto-layouted shapes), and **Flex** (free shapes) views. A _Sequence typing type switcher_ selects RNA/DNA/Peptide interpretation for keyboard input (`Ctrl+Alt+R/D/P`).
- **Adding monomers** — type/paste in sequence mode, drag-and-drop from the library, use the card _arrow icon_ (autochain), or open/paste files.
- **Bonds** — the _Bond tool_ makes single covalent bonds (at attachment points or centers, with a _Select Attachment Points_ dialog when a default bond is ambiguous) and hydrogen bonds (center-to-center only).
- **Antisense** — _Create Antisense Strand_ (`Shift+Alt+R` / `Shift+Alt+D`) adds an RNA/DNA complement with hydrogen bonds. A sync/non-sync toggle governs double-stranded editing in sequence mode.
- **Properties** — _Calculate Properties_ (`Alt+C`) shows molecular formula/mass plus peptide- or nucleic-acid-specific metrics.

## Guarantees

- Monomer shape and color encode type (hexagons = amino acids, rounded squares = sugars, rhombuses = bases, circles = phosphates, pentagons = nucleotides, etc.).
- Hydrogen bonds never require attachment points and connect monomer centers only.
- Presets and per-mode monomers-per-line counts are cached in the browser and restored on reopening.
- The macromolecules editor keeps its own 32-step undo history, separate from molecules mode (see [undo-redo](../undo-redo/spec.md)).
- A drag-drop that places a monomer/preset **and** creates a bond is undoable as a single atomic step (both the placed entity and the bond are removed together on undo).

## Limitations

- The eraser is disabled in sequence layout mode.
- Bond preview and _Edit Attachment Points…_ are unavailable for hydrogen bonds.
- Across modes: molecules drawn in one mode are **visible but not editable** in the other; monomers appear as full abbreviations (not shapes/letters) in molecules mode until expanded.
- Some polymer properties are computed only for natural analogues and/or double-stranded sequences.
- `bondLength` does not yet apply to real atom-to-atom bonds inside macro content; it is a no-op there (see the bond-length requirement above).
- Reset to Select Tool only covers placing a monomer or RNA preset; completing a bond-placement action does not yet reset the active tool.

## Related

- Library: [monomer-library](../modules/monomer-library.md) · UI: [ketcher-macromolecules](../modules/ketcher-macromolecules.md) · Bridge: [editor-engine](../modules/editor-engine.md)
- See also: [import-export](./import-export.md), [clipboard](./clipboard.md), [monomer-replacement-drag-drop](../../openspec/changes/archive/2026-08-13-monomer-replacement-drag-drop/)
