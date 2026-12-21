# Spec Delta

## ADDED Requirements

### Requirement: Atom display settings apply in macromolecules mode

When the macro canvas renders an atom (inside a CHEM/atomistic monomer or a pasted small-molecule fragment), the system SHALL apply the `carbonExplicitly`, `showCharge`, `showValence`, `showHydrogenLabels`, and `atomColoring` settings the same way micromolecules mode does, instead of deciding label visibility and coloring purely from chemistry state.

#### Scenario: Carbon labels shown explicitly in macro mode

- **WHEN** `carbonExplicitly` is enabled and an atom-containing monomer is rendered in macro mode
- **THEN** every carbon atom's label is drawn, matching micromolecules mode with the same setting

#### Scenario: Charge, valence, and hydrogen label display follow settings in macro mode

- **WHEN** `showCharge`, `showValence`, or `showHydrogenLabels` is changed while macro mode is active
- **THEN** rendered atoms in macro mode show or hide charge, valence, and hydrogen labels accordingly, matching micromolecules mode with the same setting

#### Scenario: Atom coloring toggle applies in macro mode

- **WHEN** `atomColoring` is disabled while macro mode is active
- **THEN** atoms rendered in macro mode use the monochrome label color instead of per-element coloring

### Requirement: Font settings apply to atom labels in macromolecules mode

The system SHALL apply the `font`, `fontsz`, and `fontszsub` settings to atom-label text rendered in macro mode, since atom labels are the only text macro mode renders through the shared atom-rendering code; monomer symbol labels SHALL be unaffected. The macro Settings panel SHALL present these fields with a hint noting they affect atom labels only.

#### Scenario: Atom label font size changes in macro mode

- **WHEN** `fontsz` is changed while macro mode is active
- **THEN** atom labels rendered in macro mode resize accordingly, and monomer symbol labels are unaffected

#### Scenario: Subscript/superscript font size changes in macro mode

- **WHEN** `fontszsub` is changed while macro mode is active
- **THEN** the hydrogen count, charge, explicit valence, and isotope text rendered alongside an atom label in macro mode resize accordingly, matching micromolecules mode with the same setting

### Requirement: Stereo-center colors and flag text apply in macromolecules mode

The system SHALL use the `colorOfAbsoluteCenters`, `colorOfAndCenters`, `colorOfOrCenters`, and `colorStereogenicCenters` settings to color stereo labels (and, per `colorStereogenicCenters`, stereo bonds) at chiral centers rendered in macro mode, and SHALL use `absFlagLabel`, `andFlagLabel`, `orFlagLabel`, and `mixedFlagLabel` as the text of the corresponding stereo flags, instead of the fixed colors and strings used today.

#### Scenario: Custom stereo-center colors shown in macro mode

- **WHEN** `colorOfAbsoluteCenters` is set to a custom color and an absolute stereo center is rendered in macro mode
- **THEN** that center's stereo label uses the custom color, matching micromolecules mode with the same setting

#### Scenario: Custom flag label text shown in macro mode

- **WHEN** `andFlagLabel` is set to a custom string and an AND stereo flag is rendered in macro mode
- **THEN** the flag is drawn with the custom text instead of the default "AND Enantiomer"

#### Scenario: Stereo bond color follows colorStereogenicCenters in macro mode

- **WHEN** `colorStereogenicCenters` is set to `BondsOnly` or `LabelsAndBonds` and a wedge or hash stereo bond at a chiral center is rendered in macro mode
- **THEN** that bond is drawn using the corresponding stereo-center color instead of the default black, matching micromolecules mode with the same setting

### Requirement: AND/OR stereo labels auto-fade in macromolecules mode

When `autoFadeOfStereoLabels` is enabled, the system SHALL fade AND/OR stereo center labels rendered in macro mode the same way micromolecules mode does.

#### Scenario: AND/OR labels fade in macro mode

- **WHEN** `autoFadeOfStereoLabels` is enabled and an AND or OR stereo center is rendered in macro mode
- **THEN** that center's label is rendered faded, matching micromolecules mode with the same setting

### Requirement: Bond geometry settings apply in macromolecules mode

The system SHALL use the `bondSpacing`, `bondThickness`, `stereoBondWidth`, and `hashSpacing` settings when rendering bonds in macro mode, instead of the fixed geometry used today, converting each to pixels the same way micromolecules mode does: `bondSpacing` is a percentage of `bondLength`, while the others carry their own CSS length unit, rather than treating the raw setting value as a pixel count.

#### Scenario: Bond spacing changes in macro mode

- **WHEN** `bondSpacing` is changed while macro mode is active
- **THEN** the gap between the parallel lines of double/triple bonds (and the equivalent spacing used by the bond selection/hover contour) in macro mode matches the pixel spacing micromolecules mode renders for the same `bondSpacing` and `bondLength` values

#### Scenario: Bond thickness changes in macro mode

- **WHEN** `bondThickness` is changed while macro mode is active
- **THEN** bonds rendered in macro mode (including bonds inside atomistic monomer content) are drawn with the new thickness, matching micromolecules mode with the same setting

#### Scenario: Stereo bond width changes in macro mode

- **WHEN** `stereoBondWidth` is changed while macro mode is active
- **THEN** wedge/hash stereo bonds rendered in macro mode are drawn with the new width

### Requirement: Bond length affects only real bonds in macromolecules mode

The `bondLength` setting SHALL apply only to real atom-to-atom bonds rendered inside macro content, for example atomistic monomers or pasted small-molecule fragments. It SHALL NOT affect the spacing between connected monomers, which has no equivalent concept in macro mode.

#### Scenario: Bond length affects only real bonds, not monomer spacing

- **WHEN** `bondLength` is changed while macro mode is active
- **THEN** real atom-to-atom bonds rendered in macro mode reflect the new length, and the spacing between connected monomers is unaffected

### Requirement: Aromatic bond circle toggle applies in macromolecules mode

When `aromaticCircle` is disabled, the system SHALL render aromatic rings in macro mode using the existing non-circle bond rendering instead of drawing the convex aromatic circle.

#### Scenario: Aromatic circle disabled in macro mode

- **WHEN** `aromaticCircle` is disabled and an aromatic ring inside macro content is rendered
- **THEN** no aromatic circle is drawn for that ring, matching micromolecules mode with the same setting

### Requirement: Smart-layout setting is respected during macro auto-layout

The system's macro auto-layout operation SHALL use the user's `smart-layout` setting value instead of always disabling it.

#### Scenario: Smart-layout enabled during macro auto-layout

- **WHEN** `smart-layout` is enabled and the user triggers macro auto-layout
- **THEN** the auto-layout request sent by macro mode carries `smart-layout: true` instead of being forced to `false`

### Requirement: Reset to Select Tool applies in macromolecules mode

When `resetToSelect` is enabled, the system SHALL switch the active macro tool back to the selection tool after a drawing action completes, the same way micromolecules mode does.

#### Scenario: Tool resets to selection after drawing in macro mode

- **WHEN** `resetToSelect` is enabled and the user completes a drawing action with a non-selection tool in macro mode
- **THEN** the active tool switches back to the selection tool

### Requirement: Valence warnings shown in macromolecules mode

When `showValenceWarnings` is enabled, the system SHALL render a valence warning on atoms with invalid valence inside macro content, the same way micromolecules mode does.

#### Scenario: Valence warning shown on an invalid atom in macro mode

- **WHEN** `showValenceWarnings` is enabled and an atom with invalid valence is rendered inside macro content
- **THEN** a valence warning indicator is drawn on that atom

#### Scenario: Valence warnings suppressed in macro mode

- **WHEN** `showValenceWarnings` is disabled
- **THEN** no valence warning indicator is drawn on any atom inside macro content

### Requirement: Validation and calculation settings apply to macro property calculation

The system's macro property-calculation request SHALL include the user's `ignore-stereochemistry-errors`, `mass-skip-error-on-pseudoatoms`, `gross-formula-add-rsites`, `gross-formula-add-isotopes`, `valence-mode`, and `aromatize-skip-superatoms` settings, the same way micromolecules mode forwards them to structure-service calls. The macro Settings panel SHALL present `valence-mode` as an enabled control, since it has a real effect on macro mode's property calculation.

#### Scenario: Mass-calculation options forwarded from macro mode

- **WHEN** `gross-formula-add-rsites` is enabled and the user requests macromolecule property calculation
- **THEN** the calculation request includes `gross-formula-add-rsites: true`

#### Scenario: Valence mode control is enabled in the macro Settings panel

- **WHEN** the Settings window is open while macro mode is active
- **THEN** the `valence-mode` control is enabled and lets the user choose between its BIOVIA 2009, BIOVIA 2017, and Default options

### Requirement: Dearomatize-on-load applies to macro structure loading

When `dearomatize-on-load` is enabled, structures loaded into macro mode SHALL be dearomatized on load, the same way micromolecules mode dearomatizes on load. The macro Settings panel SHALL present this setting as an enabled control.

#### Scenario: Structure dearomatized on load into macro mode

- **WHEN** `dearomatize-on-load` is enabled and a structure containing aromatic rings is loaded into macro mode
- **THEN** the loaded structure is dearomatized, matching micromolecules mode with the same setting

#### Scenario: Dearomatize-on-load control is enabled in the macro Settings panel

- **WHEN** the Settings window is open while macro mode is active
- **THEN** the `dearomatize-on-load` control is enabled, letting the user toggle it the same way micromolecules mode does

### Requirement: Reaction component margin size applies on the macro canvas

The system SHALL forward the `reactionComponentMarginSize` setting to layout requests that place reaction components on the macro canvas, the same way micromolecules mode forwards it.

#### Scenario: Reaction component margin forwarded from macro mode

- **WHEN** `reactionComponentMarginSize` is changed and the user triggers layout of a reaction placed on the macro canvas
- **THEN** the layout request sent by macro mode includes the updated margin value

### Requirement: Settings changes reach micromolecules mode's structure-service calls regardless of where they were made

Micromolecules mode's structure-service calls (`layout`, `clean`, `aromatize`, `dearomatize`, `automap`, `analyse`, `check`) SHALL use the current value of every forwarded setting, including a setting last changed through the macro Settings panel, not only one changed through micromolecules mode's own Settings dialog.

#### Scenario: Reaction component margin set in macro mode applies to micro mode's own layout

- **WHEN** `reactionComponentMarginSize` is changed while macro mode is active and the user then switches to micromolecules mode and triggers layout
- **THEN** the layout request sent by micromolecules mode includes the updated margin value

### Requirement: Rotation step applies to macro mode's rotation handle

The system SHALL use the `rotationStep` setting as the snap increment when the user drags the rotation handle to rotate a macro-mode selection, the same way micromolecules mode's rotate tool snaps to it (holding Ctrl bypasses snapping for free rotation in both modes). The macro Settings panel SHALL present this field enabled, matching micromolecules mode.

#### Scenario: Custom rotation step snaps macro mode's rotation handle

- **WHEN** `rotationStep` is set to a custom value and the user drags the rotation handle over a macro-mode selection without holding Ctrl
- **THEN** the selection's rotation snaps to multiples of the custom value, matching micromolecules mode's rotate tool with the same setting

#### Scenario: Ctrl bypasses rotation snapping in macro mode

- **WHEN** the user drags the rotation handle over a macro-mode selection while holding Ctrl
- **THEN** the selection rotates freely, ignoring `rotationStep`

### Requirement: Settings without macro-mode meaning are disabled in macro mode

The Settings window SHALL disable, when macro mode is active, every control for a setting with no macro-mode effect: the 3D Viewer settings (`miewMode`, `miewTheme`, `miewAtomLabel`), the debug ID-overlay settings (`showAtomIds`, `showBondIds`, `showHalfBondIds`, `showLoopIds`), and — until its underlying macro feature exists — `imageResolution`. Each disabled control SHALL show a tooltip explaining why it has no effect in macro mode.

#### Scenario: 3D Viewer settings disabled in macro mode

- **WHEN** the Settings window is open while macro mode is active
- **THEN** the 3D Viewer group's controls are disabled and show a tooltip explaining they have no effect in macro mode

#### Scenario: Debug ID-overlay settings disabled in macro mode

- **WHEN** the Settings window is open while macro mode is active
- **THEN** `showAtomIds`, `showBondIds`, `showHalfBondIds`, and `showLoopIds` are disabled and show a tooltip explaining they have no effect in macro mode

#### Scenario: Image resolution disabled in macro mode

- **WHEN** the Settings window is open while macro mode is active
- **THEN** `imageResolution` is disabled and shows a tooltip explaining the underlying macro feature does not exist yet

### Requirement: Atom label settings redraw existing atoms immediately in macromolecules mode

Macro atom renderers read `SettingsService` live at render time, but an already-rendered atom label does not redraw on its own when a setting changes — redrawing happens only on the next model-driven (Command) update. The system SHALL force a redraw of every already-rendered atom label immediately when an atom-display or font setting changes while macro mode is active, without requiring an unrelated model change first.

#### Scenario: Atom display and font settings redraw existing atom labels immediately

- **WHEN** `font`, `fontsz`, `fontszsub`, `carbonExplicitly`, `showCharge`, `showValence`, `showHydrogenLabels`, or `atomColoring` is changed while macro mode is active
- **THEN** every already-rendered atom label on the macro canvas reflects the new setting immediately, without needing an unrelated model change first

### Requirement: Atom label redraw preserves stereo-center and CIP labels in macromolecules mode

When an atom label is redrawn immediately after a setting change in macro mode, the redraw SHALL preserve any rendered stereo-center label and CIP label on that atom rather than removing them.

#### Scenario: Stereo-center and CIP labels survive an atom label redraw

- **WHEN** any atom-label setting is changed while macro mode is active and an atom has a rendered stereo-center label or CIP label
- **THEN** that stereo-center label and CIP label are still present after the redraw, not removed and left unrendered

### Requirement: Bond geometry settings redraw existing bonds immediately in macromolecules mode

Macro bond renderers read `SettingsService` live at render time, but an already-rendered bond does not redraw on its own just because a setting changed — redrawing happens only on the next model-driven (Command) update. The system SHALL force a redraw of every already-rendered bond immediately when a bond-geometry setting changes while macro mode is active, without requiring an unrelated model change first.

#### Scenario: Bond geometry settings redraw existing bonds immediately

- **WHEN** `bondSpacing`, `bondThickness`, `stereoBondWidth`, `hashSpacing`, or `aromaticCircle` is changed while macro mode is active
- **THEN** every already-rendered bond on the macro canvas reflects the new setting immediately, without needing an unrelated model change first

### Requirement: Stereo flag settings redraw existing stereo flags immediately in macromolecules mode

Macro stereo-flag renderers read `SettingsService` live at render time, but an already-rendered stereo flag does not redraw on its own just because a setting changed — redrawing happens only on the next model-driven (Command) update. The system SHALL force a redraw of every already-rendered stereo flag immediately when a stereo-flag setting changes while macro mode is active, without requiring an unrelated model change first.

#### Scenario: Stereo flag settings redraw existing stereo flags immediately

- **WHEN** `showStereoFlags`, `ignoreChiralFlag`, `absFlagLabel`, `andFlagLabel`, `orFlagLabel`, or `mixedFlagLabel` is changed while macro mode is active
- **THEN** every already-rendered stereo flag (ABS/AND/OR/Mixed box) on the macro canvas appears, disappears, or updates its label text immediately to match the new setting, without needing an unrelated model change first
