## ADDED Requirements

### Requirement: Labels of contracted groups

In Molecules mode the system SHALL draw the counts in the formula of a contracted group as subscripts, and SHALL have the atom that the group is bonded by at the end of its bond. The name of the group does not change.

#### Scenario: Group on the right

- **WHEN** a contracted NO2 group is on the right of the atom it is bonded to, or straight above or below it
- **THEN** its label reads NO₂, with the N at the end of the bond

#### Scenario: Group on the left

- **WHEN** a contracted NO2 or CO2Et group is on the left of the atom it is bonded to, also after a flip, a rotation or a move
- **THEN** its label reads O₂N or EtO₂C, with the N or C at the end of the bond

#### Scenario: Names that are not formulas

- **WHEN** the name of a contracted group is not a formula of its atoms, such as Boc, TBDMS or Ph
- **THEN** the label shows the name as it is

#### Scenario: No bond or several bonds

- **WHEN** a contracted group has no bond, or more than one
- **THEN** its formula is centered and keeps its order
