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
