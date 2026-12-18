# Spec Delta

## ADDED Requirements

### Requirement: Moving stereo labels

The system SHALL let the user drag a stereo label with the Select tool to a new place on the canvas. Stereo labels are the CIP label of a stereocenter ((R), (S), (r), (s)), the CIP label of a double bond ((E), (Z)), and the enhanced-stereo label of a stereocenter (&n, orn, abs). Dragging a label moves only that label.

#### Scenario: Dragging a stereocenter CIP label

- **WHEN** the user presses on the (R) label of a stereocenter with the Select tool and drags it
- **THEN** the label follows the pointer and stays where it is released
- **AND** the stereocenter atom and its bonds do not move and are not selected

#### Scenario: Dragging a double-bond CIP label

- **WHEN** the user presses on the (E) label of a double bond with the Select tool and drags it
- **THEN** the label stays where it is released
- **AND** the double bond and its atoms do not move and are not selected

#### Scenario: Dragging an enhanced-stereo label

- **WHEN** the structure shows an or1 label on a stereocenter and the user drags that label with the Select tool
- **THEN** only the or1 label moves
- **AND** the atom, its CIP label, and any query or atom-mapping text of that atom stay where they were

#### Scenario: Hovering a stereo label

- **WHEN** the user hovers a stereo label with the Select tool
- **THEN** the label is highlighted and the pointer shows that it can be moved

#### Scenario: Label that was never moved

- **WHEN** a structure has stereo labels and none has been moved
- **THEN** every stereo label is drawn where it is drawn today

### Requirement: Moved stereo label follows its owner

A moved stereo label SHALL keep its place relative to its atom or bond, so it follows when that atom or bond moves.

#### Scenario: Moving the structure after moving a label

- **WHEN** the user has moved the (S) label of a stereocenter and then moves the whole structure
- **THEN** the label moves with the structure and keeps the same place relative to its atom

### Requirement: Undoing a stereo label move

Each drag of a stereo label SHALL be one step in the undo history.

#### Scenario: Undo and redo a label move

- **WHEN** the user drags the (E) label, then presses Undo
- **THEN** the label returns to the place it had before the drag
- **AND** pressing Redo puts it back where it was released

#### Scenario: Undo after deleting the owner

- **WHEN** the user moves the (R) label of a stereocenter, deletes that atom, and presses Undo
- **THEN** the atom comes back with its (R) label at the moved place
- **AND** pressing Undo again returns the label to its default place

#### Scenario: Click without dragging

- **WHEN** the user presses and releases a stereo label without moving the pointer
- **THEN** no step is added to the undo history

### Requirement: Interrupted stereo label drag

A stereo label drag that is interrupted before the user releases the pointer SHALL leave no partial move.

#### Scenario: Switching tools during a drag

- **WHEN** the user is dragging a stereo label and switches to another tool before releasing
- **THEN** the label returns to the place it had before the drag
- **AND** no step is added to the undo history

#### Scenario: Leaving the canvas during a drag

- **WHEN** the user drags a stereo label off the canvas, releases the pointer outside, and moves back over the canvas
- **THEN** the label no longer follows the pointer

### Requirement: Resetting stereo label positions

The system SHALL return every moved stereo label to its default place when the user clicks _Calculate CIP_.

#### Scenario: Calculate CIP after moving labels

- **WHEN** the user has moved an (S) label, an (E) label, and an &1 label, then clicks _Calculate CIP_
- **THEN** all stereo labels are drawn at their default places

### Requirement: Stereo label positions are not saved

Moved stereo label positions SHALL exist only in the open editor. The system SHALL NOT write them to any file format.

#### Scenario: Saving after moving a label

- **WHEN** the user moves the (R) label of a stereocenter and saves the structure as KET or MOL
- **THEN** the saved file is the same as if the label had not been moved

#### Scenario: Reopening a saved structure

- **WHEN** the user moves a stereo label, saves the structure, and opens the saved file
- **THEN** the label is drawn at its default place
