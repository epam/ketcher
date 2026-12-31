## ADDED Requirements

### Requirement: Calculating the weight of a polymer chain

The system SHALL show, in _Calculated Values_ below the other values, the formula and weight of each repeating unit (SRU polymer S-group) and of the end groups of every chain that is at least partly selected, or on the canvas without a selection, and SHALL convert between the number of units and the weight of the whole chain. Atoms without a weight (R-groups, query atoms) are pointed out, and `*` ends weigh nothing.

#### Scenario: Weight for a number of units

- **WHEN** a chain with one repeating unit is on the canvas and the user enters a number of units
- **THEN** the dialog shows the weight of the end groups plus that many units

#### Scenario: A salt

- **WHEN** ions are in the same brackets as the chain
- **THEN** they are part of the repeating unit, not a chain of their own

#### Scenario: Number of units for a weight

- **WHEN** the user enters a weight for a chain with one kind of unit
- **THEN** the dialog shows how many units give that weight
