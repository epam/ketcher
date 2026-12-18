# Templates, Functional Groups & Structural Groups

## Purpose

Drawing common rings, reusable fragments, functional groups, Markush (R-Group) structures, and structural (S-Group) annotations atom-by-atom is slow and error-prone. Ketcher provides libraries and grouping tools so users insert and annotate these constructs directly.

## Requirements

Inserting a template or group produces a well-formed structure; abbreviated groups behave as single units until expanded.

### Requirement: Fusing a ring onto an atom

The system SHALL ensure that the ring is fused to the structure through that atom.

#### Scenario: Fusing a ring onto an atom

- **WHEN** the user selects a ring template and clicks an existing atom
- **THEN** the ring is fused to the structure through that atom

### Requirement: Bond-to-bond template fusion

The system SHALL ensure that the template's default bond replaces the clicked bond without changing that bond's length.

#### Scenario: Bond-to-bond template fusion

- **WHEN** the user clicks a bond with a ring template selected
- **THEN** the template's default bond replaces the clicked bond without changing that bond's length

### Requirement: Expanding and contracting a functional group

The system SHALL ensure that the group's internal atoms/bonds are shown and then re-collapsed to the label, preserving chemistry.

#### Scenario: Expanding and contracting a functional group

- **WHEN** the user chooses _Expand_ on a contracted functional group and later _Contract_
- **THEN** the group's internal atoms/bonds are shown and then re-collapsed to the label, preserving chemistry

### Requirement: Neighbour structures follow an expanding or contracting abbreviation

The system SHALL ensure that each neighbouring fragment is shifted as a rigid piece so that its bonds to the abbreviation keep the length and angle they had before, whether they end on the collapsed label or on the attachment atom; and expanding and then contracting again returns every neighbouring atom to its original position.

#### Scenario: Neighbour structures follow an expanding or contracting abbreviation

- **WHEN** the user expands or contracts an abbreviation that is bonded to surrounding structure
- **THEN** each neighbouring fragment is shifted as a rigid piece so that its bonds to the abbreviation keep the length and angle they had before, whether they end on the collapsed label or on the attachment atom
- **AND** expanding and then contracting again returns every neighbouring atom to its original position

### Requirement: Editing atoms inside an abbreviation is blocked

The system SHALL ensure that Ketcher blocks the edit and offers to _Remove the Abbreviation_.

#### Scenario: Editing atoms inside an abbreviation is blocked

- **WHEN** the user applies an incompatible tool to an atom inside a functional group
- **THEN** Ketcher blocks the edit and offers to _Remove the Abbreviation_

### Requirement: Creating a Markush R-Group member

The system SHALL ensure that the fragment becomes an R-Group member linked to the corresponding R-Group position(s).

#### Scenario: Creating a Markush R-Group member

- **WHEN** the user assigns a fragment to an R-Group label and defines its attachment point(s)
- **THEN** the fragment becomes an R-Group member linked to the corresponding R-Group position(s)

### Requirement: Creating a component S-group

The S-Group Properties dialog SHALL offer the type `Component` directly after `Superatom`. When `Component` is selected, the dialog SHALL show an optional `Component order` field that accepts only whole numbers from 1 upward, and SHALL allow applying with the field empty.

#### Scenario: Component is listed after Superatom

- **WHEN** the user opens the type list of the S-Group Properties dialog
- **THEN** the list shows Data, Multiple group (#), SRU polymer (n), Copolymer (co), Superatom, Component, Query component, Nucleotide Component, in this order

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

### Requirement: Showing standard S-group labels

The system SHALL show the standard label of an S-group type next to its name in the S-Group Properties dialog, and SHALL draw the standard Copolymer label at the lower-right corner of the Copolymer bracket.

#### Scenario: Type and subtype names in the dialog

- **WHEN** the user opens the Type dropdown of the S-Group Properties dialog
- **THEN** the options read _Multiple group (#)_, _SRU polymer (n)_ and _Copolymer (co)_, and the other types are unchanged
- **AND** for a Copolymer the Subtype dropdown offers _<Blank>_, _Random (ran)_, _Block (blk)_ and _Alternating (alt)_

#### Scenario: Label at the Copolymer bracket

- **WHEN** a Copolymer S-group is on the canvas
- **THEN** its bracket shows `co` when it has no subtype, and `ran`, `blk` or `alt` for the Random, Block and Alternating subtypes
- **AND** a Multiple group still shows its repeat count, an SRU polymer its polymer label, and Data, Superatom, Query component and Nucleotide component S-groups are unchanged

#### Scenario: Saved values stay standard

- **WHEN** a Copolymer is saved to KET or a molfile and opened again
- **THEN** its subtype is still written as `RAN`, `BLO` or `ALT`, and after reopening the bracket and the dialog show the same subtype

## User interaction

- **Templates** — the _Templates_ toolbar and the _Structure Library_ (`Shift+t`) provide rings and predefined structures. Click canvas to place, click an atom for a fused structure, or click/drag on a bond for bond-to-bond fusion. Users can save custom templates (name + default attachment atom/bond) into _User Templates_.
- **Functional Groups** — the _Functional Groups_ library tab (`Shift+f`) inserts predefined groups. They can replace an atom, be dropped on the canvas, or be joined by dragging a single bond. Groups are abbreviated to a label and can be **Expanded**, **Contracted**, or have their **Abbreviation Removed** from the right-click menu.
- **R-Groups (Markush)** — the _R-Group_ toolbox: _R-Group Label_, _R-Group Fragment_, and _Attachment Point_ tools, plus _R-Group Logic_ (occurrence, RestH, If-R(i)-Then conditions).
- **S-Groups** — the _S-Group tool_ (`Mod+g`) marks a fragment as Data, Multiple group, SRU Polymer, Copolymer, Superatom, Component (with an optional order), Query component, or Nucleotide Component.

## Guarantees

- Functional groups and Superatom S-Groups can only be selected/moved/deleted as a whole; their chemical meaning is preserved when contracted.
- Templates keep the initial structure's bond lengths on fusion.
- Functional groups are treated as super atoms when opening/saving `.mol` files.

## Limitations

- The set of built-in functional groups is fixed and not user-editable.
- _Aromatize_ / _Dearomatize_ do not apply to rings that are part of a functional group.
- Individual atoms/bonds of an abbreviation are inaccessible until the abbreviation is removed.
- A neighbouring fragment that itself contains further abbreviations is repositioned by an approximate row-based heuristic rather than by exact bond geometry, so expanding or contracting a chain of abbreviations can still distort the bonds between them.
- A Component S-Group is not tied to a mixture: it can exist without one, and two components can have the same order.
- The S-Group Properties dialog accepts a component order up to 999, the largest number Molfile V2000 can store.
- The Block copolymer subtype is stored and saved as `blo` / `BLO` (the MDL and Indigo value); the dialog and the bracket label show the standard abbreviation `blk`.
- This is a **molecules-mode** feature.

## Related

- Model: [domain.md](../domain.md) (SGroup, RGroup) · Engine: [editor-engine](../modules/editor-engine.md)
- See also: [atom-editing](./atom-editing.md), [import-export](./import-export.md)
