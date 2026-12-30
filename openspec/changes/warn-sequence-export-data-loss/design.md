# Design

## Context

See proposal.md for the motivation and specs/import-export/spec.md for the user-visible contract. The macromolecules Save dialog serializes the drawing and asks Indigo to convert it. Before the conversion it already runs checks for sequence formats (sequence type recognition, RNA and DNA mix) and shows non-blocking notices for HELM through the editor's error event, which the app renders as a toast.

## Goals / Non-Goals

**Goals:**

- Detect modified monomers and side-chain connections (including cyclic chains) from the drawing model.
- Show a non-blocking notice for each, only for FASTA, Sequence (1-letter code) and Sequence (3-letter code).

**Non-Goals:**

- Change the conversion, its output, or loading.
- Warn about terminal phosphates in FASTA (epam/ketcher#4290).
- Add a Warnings tab to the macromolecules Save dialog.

## Decisions

- Put both checks on the drawing entities manager, next to the existing FASTA applicability checks. They need only the monomers, the bonds and the chains collection of the domain layer, so detection stays out of UI code and is unit-tested without rendering.
- Modified monomers: reuse the monomer's existing modification check (label and name compared with the natural analog) for peptides, RNA bases, sugars, phosphates and unsplit nucleotides. Skip ambiguous monomers, which have no single analog to compare. Treat the DNA sugar `dR` as natural: its analog is `R`, but sequence formats write DNA without loss.
- Side-chain connections: use the bond's existing side-chain flag and exclude hydrogen bonds, which always report themselves as side-chain connections but are not lost the way a covalent side chain is. A cyclic chain closes through backbone attachment points, so it is detected separately from the chains collection.
- Dispatch the existing localized error event, as the HELM notices do, so the toast does not block the conversion. The two notices are separate messages, so both can show at once. Their text is added to every macromolecules locale: English, Spanish and Simplified Chinese.
- IDT is left out because it can express modifications.

## Risks / Trade-offs

- [The modification check could flag a natural monomer] → Unit tests cover natural and modified amino acids, RNA bases, sugars (`R`, `dR`, `mR`) and phosphates (`P`, `sP`), and the amino acid `dR`.
- [Building the chains collection on a large structure costs time] → The check runs once per format selection, only for the three sequence formats, and only when no side-chain bond was found first.

## Migration Plan

No data migration or dependency change is required. Roll back by reverting the two checks, the Save dialog notices and the locale entries together.
