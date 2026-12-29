## ADDED Requirements

### Requirement: Aligning and distributing a selection

The system SHALL offer to align the selected objects by their left edges, centers, right edges, top edges, middles, or bottom edges, and to distribute them with even gaps horizontally or vertically. A whole molecule moves as one object, also when only a part of it is selected, and keeps its geometry.

#### Scenario: Aligning molecules

- **WHEN** the user selects two or more molecules, arrows, pluses, texts, shapes, or images and picks an alignment from the _Align_ submenu of the context menu
- **THEN** they move in one direction only until the chosen edges or centers are in line, as a single undoable step

#### Scenario: Labels and salts

- **WHEN** a molecule has S-group data or stereo flags beside it, or an S-group holds it together with another
- **THEN** all of these move along with it

#### Scenario: Distributing needs three objects

- **WHEN** the selection belongs to only two objects
- **THEN** both distribute options are disabled, since there is a single gap

#### Scenario: Nothing to align

- **WHEN** the selection belongs to one object
- **THEN** the context menu has no _Align_ submenu
