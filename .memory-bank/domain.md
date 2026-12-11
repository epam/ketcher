# Domain

> What concepts exist in the problem domain?

## Overview

Ketcher operates in two chemical domains simultaneously. The **micromolecules domain** covers small molecules, reactions, and the classical 2D chemistry model. The **macromolecules domain** covers biological polymers — peptides, RNA, DNA, and arbitrary chemical monomers (CHEM) — linked via covalent attachment points and hydrogen bonds.

---

## Molecules

### Atom (micromolecules)

A single atom in a 2D chemical structure. It carries an element symbol, charge, isotope label, and stereo flag. It also knows which S-groups it belongs to, which bonds connect it to neighbors, and whether it is a query atom (element list, exclusion list, or pseudo-atom).

### Bond (micromolecules)

A connection between two atoms. It has a bond type (single, double, triple, aromatic, haptic, and others), a stereo direction (up, down, either), and optional query flags. A haptic bond may terminate on an attachment group instead of an atom.

### Attachment Group (micromolecules)

A set of atoms that together form the π system of a haptic ligand. Membership is the atom set; the group center is derived from those atoms. The group may carry a charge and a radical that belong to the π system as a whole, independent of any member atom’s charge or radical. Those properties take no part in gross formula, molecular weight, or valence. An unoccupied group has no haptic bond; an occupied group is an endpoint of one or more haptic bonds.

### Struct

The central data model for the micromolecules domain. It is a graph that holds all atoms, bonds, S-groups, half-bonds, ring loops, reaction arrows and plus signs, fragment groupings, and R-group definitions. It also carries flags for whether the structure is a reaction, is chiral, or contains query features. Deep-copying a struct is the basis of undo/redo and serialization.

### SGroup (S-Group / Superatom / Query Component)

A named group of atoms and bonds with a specific chemical meaning. The supported types are: superatom (an abbreviation or functional-group expansion), multiple group (a repeating fragment), structural repeating unit (a polymer bracket), data S-group (carrying arbitrary key/value data), generic group, and query component. A special subtype — the monomer micromolecule — represents a macromolecule monomer as an S-group inside a struct, serving as the serialization bridge between the two editor domains.

### FunctionalGroup

TBD

### RGroup

A variable attachment point in a structure. An R-group holds one or more fragment alternatives along with occurrence and rest-hydrogen settings, enabling the representation of Markush structures.

### Fragment

A connected component of the molecule graph. Atoms that have no bond path between them belong to different fragments. Fragments are used for layout, clipboard operations, and identifying independent parts of a structure.

### Reaction

A structure in which a reaction flag is set and reaction arrows and plus signs are present. Reactants, agents, and products are identified by the positions of the atoms and fragments relative to the arrows.

---

## Macromolecules

### BaseMonomer

The abstract base for all polymer building blocks on the macromolecules canvas. Every monomer holds a reference to its library template (which carries the symbol, name, class, natural analogue, and aliases), a map of its attachment points to the bonds currently occupying them, a canvas position, and a list of hydrogen bonds it participates in. Concrete kinds are: peptide, sugar, phosphate, RNA base, CHEM, ambiguous monomer, unresolved monomer, and empty monomer.

### PolymerBond

A covalent bond between two monomers, connecting a specific attachment point on each end (for example R2 on one monomer to R1 on the next).

### MonomerToAtomBond

A covalent bond between a monomer and an atom of a small-molecule fragment drawn on the macro canvas. It connects a specific attachment point on the monomer to the atom.

### HydrogenBond

A non-covalent bond between monomers. Used for nucleotide bases to represent base-pairing in double-stranded RNA or DNA in sequence mode. It is visually distinct from a covalent polymer bond and does not occupy attachment points.

### AttachmentPoint

A named connection site on a monomer (R1, R2, R3, and so on) through which it can form a polymer bond. The naming follows the KET format and IUPAC convention.

### DrawingEntity

The abstract base for every item that can exist on the macromolecules canvas. It carries a canvas position, selection state, and a reference to its visual renderer.

### DrawingEntitiesManager

The central data model for the macromolecules canvas. It holds indexed collections of monomers, polymer bonds, hydrogen bonds, monomer-to-atom bonds, and any small-molecule atoms and bonds. It also owns the hidden struct used as a serialization bridge and exposes methods for layout (snake, flex, circular), chain analysis, and antisense-strand computation.

---

### ChainsCollection / Chain / SubChain

A hierarchical grouping of monomers into their polymer chains for the purposes of sequence rendering, layout, and hydrogen-bond computation. A chains collection holds all chains on the canvas. Each chain represents a full polymer backbone. Each chain is further divided into typed sub-chains (peptide, RNA, phosphate, or CHEM). Sub-chains contain the actual sequence nodes (see below).

### SequenceNode types

The individual nodes used when a chain is interpreted as a sequence:

- **Monomer sequence node** — wraps a single monomer for display as one sequence position.
- **Nucleotide** — a fully connected sugar + RNA base + phosphate triplet, displayed as a single letter in sequence mode.
- **Nucleoside** — a sugar + RNA base pair with no phosphate.
- **Unsplit nucleotide** — a nucleotide that has not yet been decomposed into its component monomers.
- **Backbone / linker / empty sequence node** — structural placeholders used to correctly lay out gaps, linkers, and sequence boundaries.
- **Ambiguous monomer sequence node** — wraps an ambiguous monomer (one that can represent any of several alternatives).

---

## Supported Chemical Formats

Via the formatter factory and the Indigo service:

| Format                     | Notes                                            |
| -------------------------- | ------------------------------------------------ |
| KET                        | Native Ketcher JSON format — full schema: [formats/ket-1.0-specification.md](./formats/ket-1.0-specification.md), [formats/ket-2.0-specification.md](./formats/ket-2.0-specification.md) |
| Molfile v2000/v3000        | MDL/Symyx Molfile                                |
| RXN                        | Reaction file                                    |
| SMILES                     | Standard SMILES                                  |
| Extended SMILES (CXSmiles) | ChemAxon CX extension                            |
| SMARTS                     | Query SMARTS                                     |
| InChI / InChIKey           | IUPAC InChI                                      |
| CDX / CDXML                | ChemDraw binary/XML                              |
| CML                        | Chemical Markup Language                         |
| SDF / RDF                  | Structure-data file                              |
| FASTA                      | Biopolymer sequences                             |
| HELM                       | Hierarchical Editing Language for Macromolecules |
| BILN                       | Biopolymer notation                              |
| IDT                        | Integrated DNA Technologies notation             |
| AxoLabs                    | AxoLabs oligo notation                           |
| Sequence (1-letter)        | Plain 1-letter amino acid / nucleotide sequence  |
| Sequence (3-letter)        | 3-letter amino acid sequence                     |
| Monomer Library            | Custom monomer definition file                   |

---

## Domain Model

**Struct** (micromolecules root entity)

| Member              | Type / Notes                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `atoms`             | `Pool<Atom>`                                                             |
| `bonds`             | `Pool<Bond>`                                                             |
| `attachmentGroups`  | `Pool<AttachmentGroup>` — π-system endpoints for haptic bonds; optional charge/radical |
| `sgroups`           | `Pool<SGroup>` — `MonomerMicromolecule` (SUP type) bridges macro ↔ micro |
| `frags`             | `Pool<Fragment>`                                                         |
| `rgroups`           | `Pool<RGroup>`                                                           |

**DrawingEntitiesManager** (macromolecules root entity)

| Member                         | Type / Notes                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `monomers`                     | `Map<id, BaseMonomer>` — subtypes: Peptide, Sugar, Phosphate, RNABase, Chem, AmbiguousMonomer |
| `polymerBonds`                 | `Map<id, PolymerBond>` — covalent inter-monomer bonds                                         |
| `hydrogenBonds`                | `Map<id, HydrogenBond>` — H-bonds between bases                                               |
| `atoms`                        | `Map<id, Atom>` — atoms drawn directly on macro canvas                                        |
| `bonds`                        | `Map<id, Bond>` — bonds drawn directly on macro canvas                                        |
| `monomerToAtomBonds`           | `Map<id, MonomerToAtomBond>`                                                                  |
| `micromoleculesHiddenEntities` | `Struct` — serialization bridge                                                               |

**ChainsCollection** hierarchy

| Level   | Type                                                                                 |
| ------- | ------------------------------------------------------------------------------------ |
| Root    | `ChainsCollection`                                                                   |
| Level 1 | `Chain[]`                                                                            |
| Level 2 | `SubChain[]` — `PeptideSubChain \| RnaSubChain \| PhosphateSubChain \| ChemSubChain` |
| Level 3 | `SubChainNode[]` — `Nucleotide \| Nucleoside \| MonomerSequenceNode \| …`            |
