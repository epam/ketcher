## Why

For a structure with an SRU polymer, _Calculated Values_ shows a formula and three times the text "Cannot calculate mass for structure with repeating units". Polymer chemists work out the weight for a number of units, or the reverse, by hand.

## What Changes

- For a structure with an SRU polymer, _Calculated Values_ shows each chain below the values of today: the formula and weight of every repeating unit and of the end groups.
- The number of units and the weight of the chain can each be entered, and give the other.
- Nothing changes for structures without an SRU polymer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `import-export`: the weight of polymer chains in _Calculated Values_.

## Impact

- **`ketcher-core`**: a new `polymerChain` module, and a helper that finds molecules.
- **`ketcher-react`**: one more part of the dialog and the locale files.
