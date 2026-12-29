## ADDED Requirements

### Requirement: Choosing the bracket type of an S-group

The system SHALL let the user choose square, round or curly brackets for every S-group type except Data, SHALL draw the chosen brackets in both editing modes, and SHALL keep the choice in KET.

#### Scenario: Default for a new S-group

- **WHEN** the user opens the S-Group Properties dialog for a new S-group
- **THEN** the _Bracket type_ picker offers `[ ]`, `( )` and `{ }`, and square brackets are selected

#### Scenario: Editing an existing S-group

- **WHEN** the user opens the dialog for an S-group with round brackets
- **THEN** round brackets are selected

#### Scenario: Only the shape differs

- **WHEN** the user changes the bracket type and applies
- **THEN** the brackets change their shape as a single undoable step, and stay in the same place with the same labels

#### Scenario: Saving to KET

- **WHEN** an S-group with round or curly brackets is saved to KET and opened again
- **THEN** it has the same brackets
- **AND** an S-group with square brackets is saved as before, without a bracket type
