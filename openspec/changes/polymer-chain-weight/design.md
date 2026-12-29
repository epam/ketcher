## Context

For a structure with an SRU polymer, _Calculated Values_ shows a formula and three times the text "Cannot calculate mass for structure with repeating units". Polymer chemists work out the weight for a number of units, or the reverse, by hand.

## Goals / Non-Goals

**Goals:**

- Weights from the same average atomic weights that Ketcher has for its elements.

**Non-Goals:**

- Distributions of chain lengths, and copolymer S-groups.

## Decisions

### Decision 1: Calculated in Ketcher, not by Indigo

Indigo refuses to calculate masses for repeating units. A formula and the atomic weights are enough.

### Decision 2: Whole chains

Of a selection, the chains it is in are shown whole: a part of one is not a polymer. Ions in the brackets with a chain are counted with its units.

### Decision 3: Unknown atoms are pointed out

R-groups and query atoms have no weight. The dialog says so instead of showing a number that looks complete. A star at the end of a chain weighs nothing.

## Risks / Trade-offs

- Molecular weight, exact mass and elemental analysis still say that they cannot be calculated for repeating units.
