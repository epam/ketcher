## ADDED Requirements

### Requirement: Growing a ring by a key

The system SHALL attach the ring of a template shortcut to the atom under the pointer by a new single bond, and SHALL fuse it to the bond under the pointer. The keys `5`, `6`, `7` and `8` stand for the saturated ring of that size, and `t` for the template that is chosen in the toolbar, or else benzene. Without an atom or bond under the pointer the digits SHALL choose the template tool with that ring.

#### Scenario: Ring on an atom

- **WHEN** the pointer is over an atom and the user presses `6`
- **THEN** a cyclohexane ring is attached to that atom by a single bond, as a single undoable step

#### Scenario: The chosen template

- **WHEN** the template tool has cyclopropane, the pointer is over an atom or a bond, and the user presses `t`
- **THEN** a cyclopropane ring is attached or fused there

#### Scenario: Ring on a bond

- **WHEN** the pointer is over a bond and the user presses `6`
- **THEN** a cyclohexane ring is fused to that bond, on the side a click with that template takes
