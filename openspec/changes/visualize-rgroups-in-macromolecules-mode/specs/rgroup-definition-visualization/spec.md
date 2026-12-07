# Spec Delta

## Purpose

Makes an R-group's definition — its member structure, enclosing brackets, number, occurrence, RestH flag, and logic condition — visible on the macromolecules canvas, following its member structure wherever it is moved.

## ADDED Requirements

### Requirement: R-group definition rendering
The system SHALL render an R-group definition on the macromolecules canvas as brackets enclosing its member fragment(s), labeled "Rn=", together with its occurrence, RestH flag, and logic condition.

#### Scenario: Definition with occurrence and RestH
- **WHEN** a structure containing an R-group definition with an occurrence range and the RestH flag set is loaded into macromolecules mode
- **THEN** the macro canvas shows brackets around the definition's structure, the "Rn=" label, and the occurrence and RestH text, matching how micromolecules mode renders the same definition

#### Scenario: Definition with a logic condition
- **WHEN** an R-group definition has an "IF...THEN" logic condition referencing another R-group number
- **THEN** the macro canvas shows the logic condition text alongside the definition's brackets

### Requirement: R-group definition is a hover-only overlay that follows its member structure
The system SHALL let the user hover an R-group definition's brackets to see them highlighted, and SHALL keep the brackets, label, occurrence, RestH, and logic condition correctly positioned around the member structure whenever its atoms are moved, without requiring a separate selection of the definition itself.

#### Scenario: Hover the definition
- **WHEN** the user hovers over an R-group definition's bracket or label on the macro canvas
- **THEN** the definition's overlay is highlighted

#### Scenario: Definition follows its moved member structure
- **WHEN** the user selects and drags the member atoms of an R-group definition
- **THEN** the brackets, label, occurrence, RestH, and logic condition move with them, remaining correctly positioned around the new location

### Requirement: Clicking an R-group definition's brackets selects and moves its member structure
The system SHALL let the user click an R-group definition's brackets or label to select all of its member atoms, and SHALL let the user then drag that selection to move the entire member structure as a unit, without introducing a separate, independently selectable composite entity for the definition.

#### Scenario: Click the bracket to select the member structure
- **WHEN** the user clicks an R-group definition's brackets or label on the macro canvas
- **THEN** every member atom of that definition becomes selected, and the brackets, label, occurrence, RestH, and logic condition show the existing selection highlight around them

#### Scenario: Drag the selection to move the definition as a unit
- **WHEN** the user drags the selection resulting from clicking an R-group definition's brackets
- **THEN** all of the definition's member atoms move together, and the brackets, label, occurrence, RestH, and logic condition stay correctly positioned around the new location
