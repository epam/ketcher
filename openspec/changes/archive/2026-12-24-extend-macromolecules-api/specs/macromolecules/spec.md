# Spec Delta

## ADDED Requirements

### Requirement: Building a sense/antisense duplex via the API

The system SHALL provide a `getDuplex` API call that, given a mandatory sense-strand input, an optional input-format hint, a mandatory RNA/DNA antisense choice, and a mandatory output format (KET, MDL Molfile V3000, or HELM), returns the sense/antisense duplex without mutating the live canvas.

#### Scenario: Building an RNA duplex as KET

- **WHEN** a host application calls `getDuplex` with a sense RNA strand, an RNA antisense choice, and KET as the output format while macromolecules mode is active
- **THEN** it resolves with the sense/antisense duplex serialized as KET, and the live canvas is unchanged

### Requirement: The input-format hint resolves using antisenseType as the polymer type

`getDuplex` has no separate `polymerType`/`letterCode` hint: the sense strand is always the same RNA/DNA polymer type as `antisenseType`. Its optional `format` hint (`'Sequence'`, `'FASTA'`, `'HELM'`, `'KET'`, or `'MOLV3000'`) resolves through the same rules `setMolecule`/`addFragment` use (see the `import-export` capability's "Format, polymer-type, and letter-code hints for structure import" requirement), with `antisenseType` supplied as the `polymerType` value whenever `format` is `'Sequence'` or `'FASTA'`; `'HELM'`/`'KET'`/`'MOLV3000'` are self-describing, same as for `setMolecule`. When `format` is omitted entirely, the sense strand's format falls back to the normal auto-detection used elsewhere, with no `getDuplex`-specific default - a plain, ambiguous sequence (one auto-detection resolves to a non-nucleotide polymer type) still rejects with "Sense/antisense duplex cannot be created for the input structure." unless the caller passes `format: 'Sequence'` (or `'FASTA'`) explicitly.

#### Scenario: A format hint resolves the sense strand as antisenseType's polymer type

- **WHEN** a host application calls `getDuplex` with a plain, polymer-type-ambiguous sequence string, `format: 'Sequence'`, and an RNA antisense choice
- **THEN** the sense strand is resolved as RNA (not the Peptide-biased auto-detection default), and the call resolves with the duplex

### Requirement: Duplex creation reports errors instead of a partial result

The `getDuplex` call SHALL reject with "Sense/antisense duplex cannot be created for the input structure." when no duplex can be formed for the input, and with "Sense/antisense duplex creation is available only in macromolecules mode" when called in molecules mode.

#### Scenario: Duplex cannot be built for the input

- **WHEN** a host application calls `getDuplex` with a sense strand that has no valid antisense complement
- **THEN** it rejects with "Sense/antisense duplex cannot be created for the input structure."

#### Scenario: Duplex creation rejected in molecules mode

- **WHEN** a host application calls `getDuplex` while molecules mode is active
- **THEN** it rejects with "Sense/antisense duplex creation is available only in macromolecules mode"

### Requirement: Unsupported antisenseType or outputFormat values are rejected, not silently misrouted

The `getDuplex` call SHALL reject with a caller-facing error naming the invalid value when `antisenseType` is not `'RNA'`/`'DNA'`, or `outputFormat` is not `'KET'`/`'MOLV3000'`/`'HELM'`, rather than falling through to a default output format.

#### Scenario: An unsupported outputFormat is rejected instead of silently degrading to a lossy format

- **WHEN** a host application calls `getDuplex` with an `outputFormat` value outside `'KET'`/`'MOLV3000'`/`'HELM'` (for example a typo such as `'MOL'`)
- **THEN** it rejects with an error naming the unsupported value, instead of silently falling through to `getStructure`'s default output format (a plain Molfile that does not carry the sense/antisense hydrogen bonds)

#### Scenario: An unsupported antisenseType is rejected

- **WHEN** a host application calls `getDuplex` with an `antisenseType` value outside `'RNA'`/`'DNA'`
- **THEN** it rejects with an error naming the unsupported value

### Requirement: Setting monomers-per-line via the API

The system SHALL provide a `setMonomersInLine` API call that takes a mandatory layout mode (snake or sequence) and a mandatory monomer count, and applies it as the current monomers-per-line setting for that mode, the same setting the Ruler input edits.

#### Scenario: Setting a valid sequence-mode count

- **WHEN** a host application calls `setMonomersInLine` with sequence mode and a positive multiple-of-ten count while sequence layout mode is active
- **THEN** the sequence-mode monomers-per-line setting is updated and the canvas re-wraps accordingly

### Requirement: Invalid monomers-per-line values are rejected

The `setMonomersInLine` call SHALL reject with "The inputted value cannot be set for [snake/sequence] layout mode." when the count is invalid for the given mode (for example, a sequence-mode count that is not a positive multiple of ten, or a non-positive snake-mode count).

#### Scenario: Rejecting an invalid sequence-mode count

- **WHEN** a host application calls `setMonomersInLine` with sequence mode and a count of 15
- **THEN** it rejects with "The inputted value cannot be set for sequence layout mode."

#### Scenario: Rejecting a negative snake-mode count

- **WHEN** a host application calls `setMonomersInLine` with snake mode and a count of -3
- **THEN** it rejects with "The inputted value cannot be set for snake layout mode."

### Requirement: Monomers-per-line is rejected outside snake/sequence layout

The `setMonomersInLine` call SHALL reject with "Setting monomers in a line is available in snake and sequence layout modes." when called in molecules mode or while flex layout mode is active.

#### Scenario: Rejecting the call outside snake/sequence layout

- **WHEN** a host application calls `setMonomersInLine` while molecules mode or flex layout mode is active
- **THEN** it rejects with "Setting monomers in a line is available in snake and sequence layout modes."

### Requirement: Switching the monomer library tab via the API

The system SHALL provide a `setLibraryTab` API call that switches the monomer library's active tab to one of Favorites, Peptide, RNA, or CHEM, SHALL reject with "Library tabs can be set only in macromolecules mode." when called in molecules mode, and SHALL reject with "Library tab must be one of Favorites, Peptide, RNA, CHEM." for any other value, without changing the library's displayed tab.

#### Scenario: Switching to the RNA library tab

- **WHEN** a host application calls `setLibraryTab` with RNA while macromolecules mode is active
- **THEN** the monomer library displays the RNA tab as active

#### Scenario: Switching library tab rejected in molecules mode

- **WHEN** a host application calls `setLibraryTab` while molecules mode is active
- **THEN** it rejects with "Library tabs can be set only in macromolecules mode."

#### Scenario: Switching library tab rejected for an invalid tab name

- **WHEN** a host application calls `setLibraryTab` with a value other than Favorites, Peptide, RNA, or CHEM while macromolecules mode is active
- **THEN** it rejects with "Library tab must be one of Favorites, Peptide, RNA, CHEM." and the monomer library keeps displaying its previously active tab

### Requirement: Switching the sequence-mode polymer type via the API

The system SHALL provide a `setPolymerType` API call that switches the sequence layout mode's typing-type switcher to Peptide, RNA, or DNA, and SHALL reject with "Polymer type switcher can be set only in sequence layout mode." when called in molecules mode or while snake or flex layout mode is active.

#### Scenario: Switching to Peptide typing in sequence mode

- **WHEN** a host application calls `setPolymerType` with Peptide while sequence layout mode is active
- **THEN** subsequent typed input in sequence mode is interpreted as peptide residues

#### Scenario: Switching polymer type rejected outside sequence mode

- **WHEN** a host application calls `setPolymerType` while molecules mode, snake layout mode, or flex layout mode is active
- **THEN** it rejects with "Polymer type switcher can be set only in sequence layout mode."

### Requirement: Hiding the monomer library via the API

The system SHALL provide a `hideLibrary` API call that hides the monomer library panel, and SHALL reject with "Hiding the library is available only in macromolecules mode." when called in molecules mode.

#### Scenario: Hiding the library panel

- **WHEN** a host application calls `hideLibrary` while macromolecules mode is active
- **THEN** the monomer library panel is hidden, the same way the library's hide-library button hides it

#### Scenario: Hiding the library rejected in molecules mode

- **WHEN** a host application calls `hideLibrary` while molecules mode is active
- **THEN** it rejects with "Hiding the library is available only in macromolecules mode."
