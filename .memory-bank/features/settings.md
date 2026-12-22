# Settings

## Purpose

Ketcher's Settings window configures atom/bond rendering, stereochemistry display, validation/calculation behavior, and layout defaults. These settings have applied to micromolecules mode since the Settings window was introduced (release 3.22). This file specifies their effect in macromolecules mode, where the window was visible and editable but most options had no effect until wired into macro's renderer pipeline and command handlers; micromolecules mode's own application of these settings is the pre-existing baseline each requirement below measures macro parity against, and is not itself specified here.

## Requirements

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

## Limitations

- `bondLength` does not yet apply to real atom-to-atom bonds inside macro content; it is a no-op there (see the bond-length requirement above).
- Reset to Select Tool only covers placing a monomer or RNA preset; completing a bond-placement action does not yet reset the active tool.

## Related

- [macromolecules](./macromolecules.md)
