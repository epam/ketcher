# Spec Delta

## Purpose

Makes an R-group definition's attachment points — the connection sites where its fragment attaches to the rest of the structure — visible on the macromolecules canvas, including the primary/secondary numbering rule micromolecules mode already applies.

## ADDED Requirements

### Requirement: R-group attachment point rendering
The system SHALL render a primary or secondary R-group attachment point on the macromolecules canvas at its attached atom, matching micromolecules-mode's attachment point marker.

#### Scenario: Render a primary attachment point
- **WHEN** an R-group definition's member fragment has a primary attachment point on one of its atoms
- **THEN** the macro canvas shows the attachment point marker at that atom

### Requirement: Attachment point numbering follows canvas-wide secondary presence
The system SHALL display every R-group attachment point on the macromolecules canvas without a number as long as no secondary R-group attachment point exists anywhere on the canvas, and SHALL display a number on every R-group attachment point, primary and secondary alike, as soon as at least one secondary R-group attachment point exists anywhere on the canvas.

#### Scenario: Only primary attachment points on canvas
- **GIVEN** the macro canvas has one or more R-group attachment points and none of them is secondary
- **THEN** none of the R-group attachment points shows a number

#### Scenario: A secondary attachment point exists
- **GIVEN** the macro canvas has at least one secondary R-group attachment point
- **THEN** every R-group attachment point on the canvas, including primary ones, shows a number

### Requirement: R-group attachment point is a hover-only overlay that follows its atom
The system SHALL let the user hover an R-group attachment point to see it highlighted, and SHALL keep it correctly positioned relative to its attached atom whenever that atom is moved.

#### Scenario: Hover an attachment point
- **WHEN** the user hovers an R-group attachment point on the macro canvas
- **THEN** the attachment point marker is highlighted

#### Scenario: Attachment point follows its moved atom
- **WHEN** the user selects and drags the atom an R-group attachment point is attached to
- **THEN** the attachment point marker moves with it, remaining correctly positioned relative to the atom

### Requirement: Clicking an R-group attachment point marker selects and moves its attached atom
The system SHALL let the user click an R-group attachment point marker to select the atom it is attached to, and SHALL let the user then drag that selection to move the atom, without introducing a separate, independently selectable entity for the attachment point.

#### Scenario: Click the marker to select the attached atom
- **WHEN** the user clicks an R-group attachment point marker on the macro canvas
- **THEN** the atom it is attached to becomes selected

#### Scenario: Drag the selection to move the attached atom
- **WHEN** the user drags the selection resulting from clicking an R-group attachment point marker
- **THEN** the attached atom moves, and the attachment point marker stays correctly positioned relative to it
