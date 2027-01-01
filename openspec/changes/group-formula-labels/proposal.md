## Why

A contracted group is drawn with its name as plain text, in the same way on every side of a molecule. Publications write the counts as subscripts and have the bonded atom next to the bond, so a nitro group on the left of a ring reads O₂N.

## What Changes

- Counts in the name of a contracted group are drawn as subscripts.
- The atom that the group is bonded by is at the end of the bond, and the formula is turned around when the bond comes from the right.
- Names that are not formulas, such as Boc or TBDMS, do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `templates-and-groups`: how the label of a contracted group is drawn.

## Impact

- **`ketcher-core`**: a helper that reads the formula, and the label of contracted groups in Molecules mode. Files and the group's name do not change.
