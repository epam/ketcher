# Spec Delta

## ADDED Requirements

### Requirement: Sequence format export notices

The system SHALL notify the user when exporting from macromolecules mode to FASTA, Sequence (1-letter code) or Sequence (3-letter code) will lose modified monomers or side-chain connections, and SHALL continue the export.

#### Scenario: Export with a modified monomer

- **WHEN** the user selects FASTA, Sequence (1-letter code) or Sequence (3-letter code) in the macromolecules Save dialog for a structure that contains a modified monomer
- **THEN** a notice says that the chosen format doesn't support modified monomers and they will be replaced by unmodified versions
- **AND** the export continues

#### Scenario: Export with a side-chain connection or a cyclic chain

- **WHEN** the user selects FASTA, Sequence (1-letter code) or Sequence (3-letter code) in the macromolecules Save dialog for a structure that contains a side-chain connection or a cyclic chain
- **THEN** a notice says that the chosen format doesn't support side-chain connections and they will be lost
- **AND** the export continues

#### Scenario: Export with only hydrogen bonds between chains

- **WHEN** the user selects one of these formats for a structure whose only connections outside the backbone are hydrogen bonds
- **THEN** no side-chain connection notice is shown

#### Scenario: Export of natural monomers

- **WHEN** the user selects one of these formats for a structure of natural monomers only, including the DNA sugar
- **THEN** no modified monomer notice is shown

#### Scenario: Export to IDT

- **WHEN** the user selects IDT for a structure with modified monomers or side-chain connections
- **THEN** neither notice is shown
