# Proposal

## Why

FASTA and the Sequence formats (1-letter and 3-letter code) keep only the backbone order of each chain, written with natural-analog letters. Saving a structure with modified monomers, side-chain connections, or cyclic chains to these formats drops that information without telling the user.

## What Changes

- When FASTA, Sequence (1-letter code) or Sequence (3-letter code) is selected in the macromolecules Save dialog and the structure contains a modified monomer, show a notice that the format doesn't support modified monomers and they will be replaced by unmodified versions.
- When the structure contains a side-chain connection or a cyclic chain, show a notice that the format doesn't support side-chain connections and they will be lost.
- Both notices are non-blocking: the conversion and the save continue.
- IDT and the other formats show neither notice. Hydrogen bonds don't count as side-chain connections. The DNA sugar `dR` counts as natural. Ambiguous monomers are not checked.

## Capabilities

### New Capabilities

### Modified Capabilities

- `import-export`: Specify the notices shown when the macromolecules Save dialog exports to FASTA or Sequence formats that lose modified monomers or side-chain connections.

## Impact

- `packages/ketcher-core`: Two checks on the drawing entities manager: modified monomers, and side-chain connections or cyclic chains.
- `packages/ketcher-macromolecules`: Show the two localized notices in the Save dialog; add the English, Spanish and Simplified Chinese strings.
- `ketcher-autotests`: The existing FASTA export test for a chain with a side-chain connection checks the notice text.
- No public API, file format or dependency changes. Loading is not affected.
- Out of scope: terminal phosphates lost in FASTA (epam/ketcher#4290).

GitHub issue: epam/ketcher#4332.
