## ADDED Requirements

### Requirement: Recognize RNA preset selections on the canvas

The system SHALL offer preset actions in Molecules and Macromolecules only for supported selections. The listed connections describe all bonds between the selected components.

#### Scenario: Selection uses a supported composition

- **WHEN** the user selects one of the following compositions in the appropriate mode
- **THEN** the selection qualifies for preset actions

| Components | Connections | Available in Sequence mode |
| --- | --- | --- |
| Phosphate and sugar | Phosphate R2 to sugar R1 | No |
| Phosphate, sugar, and base | Phosphate R2 to sugar R1 and base R1 to sugar R3 | No |
| Sugar and base | Base R1 to sugar R3 | Yes |
| Sugar, base, and phosphate | Phosphate R1 to sugar R2 and base R1 to sugar R3 | Yes |
| Sugar and phosphate | Phosphate R1 to sugar R2 | Yes |

#### Scenario: Selection has no matching library preset

- **WHEN** the user opens the context menu of a supported selection with no matching preset in the library
- **THEN** the menu offers _Create Preset_ in the same section and above _Create monomer_
- **AND** choosing it loads the selected components and their properties into the wizard with an empty preset Code

#### Scenario: Selection has a matching library preset

- **WHEN** the user opens the context menu of a supported selection that matches a library preset
- **THEN** the menu offers _Edit Instance of Preset_ followed by _Edit all Instances of Preset_ in the position used by _Create Preset_

#### Scenario: Selection is outside the supported compositions

- **WHEN** the user opens the context menu for a selection with a different composition, incorrect attachment points, or extra internal connections
- **THEN** the three preset actions are absent

### Requirement: Save preset edits from the wizard

The wizard SHALL preserve the loaded component properties and apply the existing preset editing rules. It SHALL return the user to the editor mode and layout from which it was opened when the wizard closes.

#### Scenario: Edit one canvas instance or duplicate a library preset

- **WHEN** the user chooses _Edit Instance of Preset_ or _Duplicate and Edit in Wizard..._
- **THEN** the wizard loads the complete preset with `_Copy` appended to the Code and the IDT and AxoLabs aliases omitted
- **AND** successfully saving from the canvas replaces the selected instance only
- **AND** saving a duplicate opened from the library leaves the canvas instances in place

#### Scenario: Edit all instances with a new Code

- **WHEN** the user chooses _Edit all Instances of Preset_ or _Edit in Wizard..._
- **THEN** the wizard loads the original preset and component properties
- **AND** saving with a different Code replaces all matching canvas instances and adds a new library entry with the visible attributes, omitting inherited IDT and AxoLabs aliases
- **AND** valid replacement aliases entered during editing are saved
- **AND** the original preset remains visible in the library

#### Scenario: Edit all instances with an unchanged Code

- **WHEN** the user saves an all-instance edit with its original Code
- **THEN** all matching canvas instances are replaced and a new library entry retains the visible attributes, including IDT and AxoLabs aliases
- **AND** the original preset remains visible in the library

#### Scenario: Component autorecognition is available

- **WHEN** the wizard is opened from a canvas selection or a library preset and component autorecognition is available
- **THEN** the component tab hides duplicates and autorecognition until the user changes that component's structure, attachment points, or type

### Requirement: Open the wizard from the preset library

The preset library menu SHALL expose both the RNA Builder and wizard paths.

#### Scenario: Open a library preset menu

- **WHEN** the user opens a preset's three-dot menu in the library
- **THEN** the RNA Builder actions are named _Edit in RNA builder..._ and _Duplicate and Edit in RNA Builder..._
- **AND** _Edit in Wizard..._ and _Duplicate and Edit in Wizard..._ appear in that order in a separate section above _Delete Preset_

#### Scenario: Choose a wizard action from the library

- **WHEN** the user chooses _Edit in Wizard..._ or _Duplicate and Edit in Wizard..._
- **THEN** the wizard follows the all-instance edit or duplicate path, respectively
