# Spec Delta

## ADDED Requirements

### Requirement: Creating a component S-group

The S-Group Properties dialog SHALL offer the type `Component` directly after `Superatom`. When `Component` is selected, the dialog SHALL show an optional `Component order` field that accepts only whole numbers from 1 upward, and SHALL allow applying with the field empty.

#### Scenario: Component is listed after Superatom

- **WHEN** the user opens the type list of the S-Group Properties dialog
- **THEN** the list shows Data, Multiple group, SRU polymer, Copolymer, Superatom, Component, Query component, Nucleotide Component, in this order

#### Scenario: Component order is optional

- **WHEN** the user selects the type `Component` and leaves `Component order` empty
- **THEN** the Apply button is enabled, and applying creates a component S-group without an order

#### Scenario: Component order accepts only positive whole numbers

- **WHEN** the user enters `0`, a negative number, a fraction, or text into `Component order`
- **THEN** the field is marked invalid and the Apply button is disabled

#### Scenario: Creating a component with an order

- **WHEN** the user selects a structure, opens the S-Group Properties dialog, selects `Component`, enters `2`, and applies
- **THEN** one component S-group with the order 2 contains the selected atoms

### Requirement: Suggested component order

When the user creates a new component S-group and at least one component S-group on the canvas has an order, the `Component order` field SHALL be prefilled with the highest component order on the canvas plus one. When no component S-group on the canvas has an order, the field SHALL be empty. The user SHALL be able to change or clear the suggested value.

#### Scenario: Next order is suggested

- **WHEN** the canvas has component S-groups with the orders 1 and 3, and the user selects `Component` for a new S-group
- **THEN** `Component order` shows 4

#### Scenario: No suggestion without ordered components

- **WHEN** the canvas has no component S-group with an order, and the user selects `Component` for a new S-group
- **THEN** `Component order` is empty

#### Scenario: Suggestion can be cleared

- **WHEN** `Component order` shows a suggested value and the user clears it and applies
- **THEN** the new component S-group has no order

### Requirement: Drawing a component S-group

A component S-group SHALL be drawn with brackets around its atoms. The abbreviation SHALL be drawn outside the closing bracket at its lower right: `c` for a component without an order, and `c` followed by the order for a component with one.

#### Scenario: Component without an order on the canvas

- **WHEN** a component S-group without an order is on the canvas
- **THEN** it is drawn with brackets and the text `c` at the lower right of the closing bracket

#### Scenario: Component with an order on the canvas

- **WHEN** a component S-group with the order 1 is on the canvas
- **THEN** it is drawn with brackets and the text `c1` at the lower right of the closing bracket

### Requirement: Editing a component S-group

Opening the S-Group Properties dialog for an existing component S-group SHALL show the type `Component` and its current order, or an empty field when it has none. The user SHALL be able to change the order, clear it, or change the type. Opening an existing component SHALL NOT replace its order with a suggested one.

#### Scenario: Existing component opens with its order

- **WHEN** the user opens the dialog for a component S-group with the order 2
- **THEN** the type is `Component` and `Component order` shows 2

#### Scenario: Existing component without an order keeps the field empty

- **WHEN** the canvas has components with the orders 1 and 2 and one without an order, and the user opens the dialog for the one without an order
- **THEN** `Component order` is empty

#### Scenario: Changing the order

- **WHEN** the user changes the order of a component from 2 to 5 and applies
- **THEN** the group is drawn with `c5`, and undo restores `c2`

### Requirement: Component S-groups in MOL and KET files

Ketcher SHALL load the Molfile S-group type `COM` from V2000 and V3000 files, and the same type from KET files, without asking to remove it. Saving to KET, Molfile V2000 or Molfile V3000 SHALL keep each component's type, atoms and order. A component without an order SHALL stay without one.

#### Scenario: Opening a Molfile with a component

- **WHEN** the user opens a Molfile that contains a `COM` S-group with the component number 2
- **THEN** no "Unsupported S-group type" question is shown and the group is on the canvas as a component drawn with `c2`

#### Scenario: KET round trip

- **WHEN** a structure with a component with the order 1 and a component without an order is saved to KET and that KET is opened again
- **THEN** both groups are present with the same atoms, one with the order 1 and one without an order

#### Scenario: Molfile V2000 round trip

- **WHEN** a structure with a component with the order 3 is saved to Molfile V2000 and that file is opened again
- **THEN** the component is present with the same atoms and the order 3
