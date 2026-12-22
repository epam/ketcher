# Settings

## Purpose

Ketcher's Settings window lets a user configure how a structure is drawn and validated — atom and bond rendering, stereochemistry display, validation and calculation behavior, and a few editor behaviors (rotation snap, reset-to-select after placing something) — and remembers those choices across sessions. One settings store backs the Settings UI in both editing modes: opening either mode's Settings UI shows the same values, and a setting changed in one is visible in the other without reopening anything, for any setting that has an effect there.

## Requirements

### Requirement: Settings persist and are shared by both editing modes

The system SHALL persist a user's settings changes so they survive a page reload, and SHALL make a setting changed through one editing mode's Settings UI immediately visible — in its Settings UI and on its canvas — from the other editing mode, for every setting that has an effect in both.

#### Scenario: A setting changed in one mode is reflected in the other

- **WHEN** the user changes a setting while one editing mode is active, then switches to the other mode
- **THEN** that mode's Settings UI shows the new value, and its canvas reflects the new value where the setting applies there

### Requirement: Atom label content, coloring, and typography

The system SHALL use `carbonExplicitly`, `showCharge`, `showValence`, `showHydrogenLabels`, and `atomColoring` to decide what is shown in and around a rendered atom label and how it is colored, and SHALL use `font`, `fontsz`, and `fontszsub` for that label's typography. These settings apply to every rendered atom label in either mode; in macromolecules mode that means atom-containing content only (atomistic monomers, pasted small-molecule fragments) — a monomer's own symbol label is unaffected. Changing any of these settings SHALL redraw every already-rendered atom label immediately, without an unrelated edit first.

#### Scenario: An atom label setting changes already-rendered labels

- **WHEN** the user changes one of these settings
- **THEN** every already-rendered atom label updates immediately to match

### Requirement: Bond rendering geometry and aromatic circles

The system SHALL use `bondSpacing`, `bondThickness`, `stereoBondWidth`, and `hashSpacing` for bond geometry, and `aromaticCircle` to decide whether an aromatic ring is drawn with a convex circle or with individual bonds. These apply to every rendered bond in either mode, including bonds inside macromolecules-mode content. Changing any of these settings SHALL redraw every already-rendered bond immediately.

#### Scenario: A bond geometry setting changes already-rendered bonds

- **WHEN** the user changes one of these settings
- **THEN** every already-rendered bond updates immediately to match

### Requirement: Bond length sets the spacing of newly drawn bonds

The system SHALL use `bondLength` as the on-canvas length of a newly drawn atom-to-atom bond. It SHALL NOT affect the spacing between connected monomers, which has no equivalent concept. This setting is not yet wired into macromolecules mode's own atom-to-atom bonds: they keep a fixed internal scale regardless of its value (see Limitations).

#### Scenario: Bond length sets the length of a new bond

- **WHEN** the user changes `bondLength` and then draws a new atom-to-atom bond where the setting applies
- **THEN** the new bond is drawn at the updated length

### Requirement: Stereochemistry display

The system SHALL show stereo flags per `showStereoFlags`, except that enabling `ignoreChiralFlag` SHALL hide them regardless (treating every stereocenter as independently defined); SHALL style stereo labels per `stereoLabelStyle`; SHALL color stereo-center labels — and, per `colorStereogenicCenters`'s `BondsOnly`/`LabelsAndBonds` modes, their bonds — using `colorOfAbsoluteCenters`, `colorOfAndCenters`, `colorOfOrCenters`, and `colorStereogenicCenters`; SHALL use `absFlagLabel`/`andFlagLabel`/`orFlagLabel`/`mixedFlagLabel` as each stereo flag's text; and, when `autoFadeOfStereoLabels` is enabled, SHALL fade AND/OR stereo-center labels. These apply to every stereocenter and stereo flag rendered on an atom, in either mode. A setting change SHALL redraw every already-rendered stereo label and flag immediately, and SHALL preserve an atom's stereo-center and CIP labels when any other setting change redraws its label.

#### Scenario: A stereochemistry display setting change is shown immediately

- **WHEN** the user changes a stereochemistry display setting while a stereocenter or flag is rendered
- **THEN** its color, text, or visibility updates immediately to match

### Requirement: Valence warnings

When `showValenceWarnings` is enabled, the system SHALL render a valence warning on every atom with invalid valence; when disabled, it SHALL show none. This applies to every rendered atom in either mode.

#### Scenario: Valence warning indicator follows the setting

- **WHEN** `showValenceWarnings` is enabled and an atom with invalid valence is rendered
- **THEN** a valence warning indicator is drawn on it; **WHEN** the setting is disabled, no indicator is drawn

### Requirement: Validation, calculation, and dearomatize-on-load settings

Requesting a property calculation (molecular formula, mass, and similar) SHALL forward the user's `ignore-stereochemistry-errors`, `mass-skip-error-on-pseudoatoms`, `gross-formula-add-rsites`, `gross-formula-add-isotopes`, `valence-mode`, and `aromatize-skip-superatoms` settings to the calculation. When `dearomatize-on-load` is enabled, a structure loaded into the editor SHALL be dearomatized on load. These settings apply from either mode; macromolecules mode's Settings UI has no control for `aromatize-skip-superatoms` specifically — its property-calculation requests still forward the setting's current value, just without a way to change it from that UI (see Limitations).

#### Scenario: Calculation settings are forwarded

- **WHEN** one of these settings is enabled and the user requests a property calculation, or loads a structure
- **THEN** the calculation or load behaves accordingly

### Requirement: Reaction component margin size

The system SHALL use `reactionComponentMarginSize` when laying out reaction components on the canvas, in either mode. It is one shared setting: a value set while one mode is active SHALL be used the next time either mode triggers that layout.

#### Scenario: A margin set in one mode applies to the other mode's layout

- **WHEN** `reactionComponentMarginSize` is changed while one editing mode is active, and the user then switches to the other mode and triggers layout
- **THEN** that layout uses the updated margin value

### Requirement: Rotation step

The system SHALL use `rotationStep` as the snap increment when the user drags the rotation handle to rotate a selection, in either mode (holding Ctrl bypasses snapping for free rotation).

#### Scenario: A custom rotation step snaps rotation

- **WHEN** `rotationStep` is set to a custom value and the user drags the rotation handle without holding Ctrl
- **THEN** the selection's rotation snaps to multiples of the custom value

### Requirement: Reset to Select Tool

When `resetToSelect` is enabled, the system SHALL switch the active tool back to the selection tool after the user completes a placement action. In macromolecules mode this currently covers placing a monomer or RNA preset only; completing a bond-placement action there does not yet reset the tool, unlike in molecules mode (see Limitations).

#### Scenario: Tool resets to selection after placing a monomer or RNA preset

- **WHEN** `resetToSelect` is enabled and the user completes placing a monomer or RNA preset in macromolecules mode
- **THEN** the active tool switches back to the selection tool

### Requirement: Settings with no effect in the active mode are disabled

The Settings UI SHALL disable a control when its setting has no effect in the currently active editing mode, and SHALL show a tooltip explaining why. In macromolecules mode this covers the 3D Viewer settings (`miewMode`, `miewTheme`, `miewAtomLabel`), the debug ID-overlay settings (`showAtomIds`, `showBondIds`, `showHalfBondIds`, `showLoopIds`), `smart-layout`, and `imageResolution`. Each such control re-enables when the user switches to a mode where the setting has an effect.

#### Scenario: A setting with no effect in the active mode is disabled with a tooltip

- **WHEN** the Settings UI is open and a setting has no effect in the active mode
- **THEN** its control is disabled and shows a tooltip explaining why; switching to a mode where it has an effect re-enables it

### Requirement: Resetting, presets, and import/export

The Settings UI SHALL let the user reset every setting to its default, load the built-in ACS (American Chemical Society) preset, and export the current settings to a file or import settings from one — with the same effect regardless of which mode's Settings UI performed the action.

#### Scenario: Loading a preset applies regardless of which mode's UI loads it

- **WHEN** the user loads a preset (default or ACS) from either mode's Settings UI
- **THEN** every setting in the preset is applied and visible from both modes

## User interaction

- A Settings icon in the top toolbar opens the Settings UI: a modal dialog in molecules mode; a non-modal panel in macromolecules mode that leaves the canvas visible underneath but intercepts its pointer events while open.
- Both present the same settings across the same tabs: General, Atoms, Bonds, Stereochemistry, Reactions, Validation, Debugging.
- **Apply** commits the staged changes; **Cancel**/closing the panel discards them.
- A "Manage Settings" menu offers **Reset to Default**, **Reset to ACS Style**, **Save** (export to a JSON file), and **Load** (import from a JSON file).

## Guarantees

- A settings change never modifies the chemical model; it is not part of undo history.
- Each setting is validated against an allowed type/range before being saved; an invalid value is rejected and the previous value is kept.
- A setting intended to affect already-rendered content is applied immediately on Apply, without requiring a reload or an unrelated edit.

## Limitations

- `bondLength` does not yet apply to atom-to-atom bonds rendered inside macromolecules-mode content; it is a no-op there.
- Reset to Select Tool in macromolecules mode only covers placing a monomer or RNA preset; completing a bond-placement action does not yet reset the active tool.
- `aromatize-skip-superatoms` has no control in macromolecules mode's Settings UI; its calculation requests from that mode still use the setting's current value, just not one a user can change from there.
- The same settings store also persists a few fields that are not exposed through either Settings UI at all — the selection tool last used in each mode, the Sequence/Snake layout line length, and recently used custom colors in color pickers. Those are configured through their own features, not this one.

## Related

- [macromolecules](./macromolecules.md)
- [stereochemistry](./stereochemistry.md)
- [selection](./selection.md)
- Settings service and its two UIs: [../modules/settings.md](../modules/settings.md)
- Where settings are read at draw time: [../modules/rendering.md](../modules/rendering.md)
