## ADDED Requirements

### Requirement: Adding two methyl groups by a key

The system SHALL add two carbons to the atom under the pointer when the user presses `g`, in the widest gap between the bonds of that atom.

#### Scenario: An isopropyl end

- **WHEN** the pointer is over the end atom of a chain and the user presses `g`
- **THEN** that atom gets two new single bonds to carbons at equal angles, as a single undoable step
