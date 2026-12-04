# Spec Delta

## Purpose

Makes R-group placeholder atoms (R1, R2, …) visible with their correct label and interactive on the macromolecules canvas, matching how micromolecules mode already renders them.

## ADDED Requirements

### Requirement: R-group atom label rendering
The system SHALL render an R-group placeholder atom on the macromolecules canvas with label text derived from its R-group number(s) (e.g. "R1", "R2"), not a generic, un-numbered placeholder symbol.

#### Scenario: Single R-group atom
- **WHEN** a structure containing an atom labeled for R-group 1 is loaded or pasted into macromolecules mode
- **THEN** the atom renders on the macro canvas with the label "R1"

#### Scenario: Atom labeled for multiple R-groups
- **WHEN** an atom belongs to more than one R-group number
- **THEN** the atom renders with all of its R-group numbers, matching micromolecules-mode label formatting for the same atom

### Requirement: R-group atom interactivity
The system SHALL let the user hover, select, and move an R-group atom on the macromolecules canvas the same way as any other atom.

#### Scenario: Select and move
- **WHEN** the user clicks and drags an R-group atom on the macro canvas
- **THEN** the atom is selected and moves with the drag, the same as a regular atom
