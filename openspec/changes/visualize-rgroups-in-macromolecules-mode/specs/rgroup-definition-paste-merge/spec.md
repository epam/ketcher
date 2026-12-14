# Spec Delta

## Purpose

Makes pasting an R-group definition in macromolecules mode merge with any existing same-numbered definition already on canvas, instead of creating a conflicting duplicate — matching the merge-on-paste behavior micromolecules mode already has.

## ADDED Requirements

### Requirement: Paste merges into an existing same-numbered R-group definition
The system SHALL, when pasting an R-group definition for Rn while an Rn definition already exists on the macromolecules canvas, add the pasted fragment(s) to the existing Rn definition instead of creating a second, separate Rn definition.

#### Scenario: Paste adds an alternative fragment to an existing definition
- **GIVEN** an R1 definition already exists on the macro canvas with one fragment
- **WHEN** the user pastes a clipboard structure containing another R1 definition with a different fragment
- **THEN** the macro canvas shows a single R1 definition whose brackets enclose both the original and the pasted fragment

### Requirement: Pasted definition properties overwrite the existing definition
The system SHALL overwrite an existing R-group definition's occurrence, RestH flag, and logic condition with the pasted definition's values when merging on paste.

#### Scenario: Pasted occurrence and RestH replace existing values
- **GIVEN** an R1 definition already exists on the macro canvas with occurrence ">0" and RestH unset
- **WHEN** the user pastes a clipboard structure containing an R1 definition with occurrence "1,2" and RestH set
- **THEN** the merged R1 definition on the macro canvas shows occurrence "1,2" and RestH set, not the original values
