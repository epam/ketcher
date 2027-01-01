## Context

The label of a contracted group is one text, centered on the middle of its atoms. The bond ends at the edge of that text, which for NO2 on the left of a ring is an oxygen's count.

## Goals / Non-Goals

**Goals:**

- Labels of contracted groups as they are in publications, without a new setting or any change to files.

**Non-Goals:**

- Macromolecules mode, where the atoms of a contracted group still show under its label (#10460).
- Images made by Indigo, which draws its own labels.
- Aliases of atoms.

## Decisions

### Decision 1: The group's atoms tell a formula from a name

A name is a formula when it consists of elements that are in the group and of common abbreviations such as Et and Ph. BOC would read as boron, oxygen and carbon, but there is no boron in the group, so it stays as it is.

### Decision 2: Turned around only when that is certain

The formula has to start with the atom that the bond is at, and the group has to have a single bond. Otherwise only the counts change. Upright bonds keep the usual order.

### Decision 3: One text element for each part

This is how the hydrogens of an atom label are drawn. The element at the bond keeps the test attributes with the whole name.

## Risks / Trade-offs

- E2E screenshots with contracted groups change.
