# Spec Delta

## ADDED Requirements

### Requirement: Reading a structure as HELM

The system SHALL provide a `getHELM` API call that returns the current macromolecules-mode structure as a HELM string, and SHALL reject with "HELM format export is available only in macromolecules mode" when called in molecules mode.

#### Scenario: Reading the current structure as HELM

- **WHEN** a host application calls `getHELM` while macromolecules mode is active
- **THEN** it resolves with the structure serialized as a HELM string

#### Scenario: Reading HELM rejected in molecules mode

- **WHEN** a host application calls `getHELM` while molecules mode is active
- **THEN** it rejects with "HELM format export is available only in macromolecules mode"

### Requirement: Reading a structure as BILN

The system SHALL provide a `getBILN` API call that returns the current macromolecules-mode structure as a BILN string, and SHALL reject with "BILN format export is available only in macromolecules mode" when called in molecules mode.

#### Scenario: Reading the current structure as BILN

- **WHEN** a host application calls `getBILN` while macromolecules mode is active
- **THEN** it resolves with the structure serialized as a BILN string

#### Scenario: Reading BILN rejected in molecules mode

- **WHEN** a host application calls `getBILN` while molecules mode is active
- **THEN** it rejects with "BILN format export is available only in macromolecules mode"

### Requirement: SDF export works in macromolecules mode

The system's `getSdf` API call SHALL return the current structure as an MDL Molfile V3000 string when called in macromolecules mode, the same string `getMolfile('v3000')` would return for that structure, instead of rejecting.

#### Scenario: Exporting SDF from macromolecules mode

- **WHEN** a host application calls `getSdf` while macromolecules mode is active
- **THEN** it resolves with the structure as an MDL Molfile V3000 string instead of rejecting

### Requirement: HELM import API is deprecated

The system's `setHelm` API call SHALL remain functional for backward compatibility but SHALL be documented as deprecated in favor of `setMolecule` with an explicit HELM format hint.

#### Scenario: Deprecated HELM import still succeeds

- **WHEN** a host application calls the deprecated `setHelm` with a valid HELM string
- **THEN** the structure is loaded the same way it was before deprecation

### Requirement: Format, polymer-type, and letter-code hints for structure import

The system's `setMolecule` and `addFragment` ("setFragment") API calls SHALL accept optional parameters identifying the input format, polymer type, and (for peptide sequences) the 1-letter or 3-letter code, and SHALL use the polymer type instead of auto-detection when importing a plain Sequence/FASTA string in macromolecules mode. Supported combinations are Sequence+RNA, Sequence+DNA, Sequence+Peptide (1-letter), Sequence+Peptide (3-letter), FASTA+RNA, FASTA+DNA, and FASTA+Peptide. `format` additionally accepts the self-describing values `'HELM'`, `'KET'`, and `'MOLV3000'` on their own (polymer type and letter code are rejected with any of them, since the content identifies its own structure).

#### Scenario: Loading a 3-letter peptide sequence with explicit hints

- **WHEN** a host application calls `setMolecule` with a 3-letter-code peptide sequence string and format/polymer-type/letter-code parameters identifying it as Sequence, Peptide, 3-letter
- **THEN** the structure is parsed using that interpretation instead of being auto-detected

#### Scenario: Loading FASTA RNA content with explicit hints into a fragment

- **WHEN** a host application calls `addFragment` with FASTA content and format/polymer-type parameters identifying it as FASTA, RNA
- **THEN** the content is parsed as an RNA FASTA fragment and added to the canvas

#### Scenario: Declaring a self-describing format on its own

- **WHEN** a host application calls `setMolecule` with `format: 'KET'`, `'MOLV3000'`, or `'HELM'` and no polymer-type/letter-code parameter
- **THEN** the structure is parsed using that declared format

#### Scenario: A self-describing format rejects a polymer-type or letter-code parameter

- **WHEN** a host application calls `setMolecule`/`addFragment` with `format: 'KET'`, `'MOLV3000'`, or `'HELM'` together with a polymer-type or letter-code parameter
- **THEN** the call rejects instead of silently ignoring the extra parameter

### Requirement: Property calculation works in macromolecules mode

The system's property-calculation API SHALL work when macromolecules mode is active, returning molecular weight in Daltons, molecular formula, isoelectric point, extinction coefficient, monomer composition, hydrophobicity, and melting temperature for the current structure.

#### Scenario: Calculating molecular weight and formula in macromolecules mode

- **WHEN** a host application requests molecular weight and formula while macromolecules mode is active
- **THEN** the call resolves with the molecular weight in Daltons and the molecular formula for the current structure

#### Scenario: Calculating monomer composition and hydrophobicity

- **WHEN** a host application requests monomer composition and hydrophobicity for a peptide structure in macromolecules mode
- **THEN** the call resolves with a list of (natural analogue, frequency) pairs and a list of (monomer number, hydrophobicity) pairs

#### Scenario: Isoelectric point and extinction coefficient are single numbers

- **WHEN** a host application requests isoelectric point and extinction coefficient for a peptide structure in macromolecules mode
- **THEN** the call resolves with each as a single number

### Requirement: Melting temperature accepts optional concentration parameters

The melting-temperature property SHALL accept optional unipositive-ion-concentration (mM) and oligonucleotide-concentration (nanoM) parameters, using default values when either is omitted, and SHALL return a single number.

#### Scenario: Calculating melting temperature with default concentrations

- **WHEN** a host application requests melting temperature for a nucleic-acid structure without supplying ion or oligonucleotide concentration
- **THEN** the call resolves with a single melting-temperature number computed using default concentration values

#### Scenario: Calculating melting temperature with explicit concentrations

- **WHEN** a host application requests melting temperature for a nucleic-acid structure with explicit ion and oligonucleotide concentration values
- **THEN** the call resolves with a single melting-temperature number computed using those values

### Requirement: A property that cannot be calculated reports a property-specific error

When a requested property cannot be computed for the current input, the call SHALL reject with "[Property name] cannot be calculated for this input." naming that property, instead of a generic error.

#### Scenario: Requesting a property that cannot be computed for the input

- **WHEN** a host application requests a property that cannot be computed for the current structure
- **THEN** the call rejects with "[Property name] cannot be calculated for this input." naming that property
