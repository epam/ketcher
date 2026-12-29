## Why

Rings and branches are what chemists draw most. Each ring takes a trip to the toolbar and a drag, while ChemDraw users press a key over an atom.

## What Changes

- Over an atom or a bond, `5`, `6`, `7` and `8` attach or fuse a saturated ring of that size, and `t` does so with the template that is chosen in the toolbar, or else benzene.
- Over an atom, `g` adds two methyl groups.
- Without an atom or bond under the pointer the ring keys choose the template tool, as `t` does now.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `atom-editing`: two methyl groups by a key.
- `templates-and-groups`: rings by a key.

## Impact

- **`ketcher-core`**: a new action for two methyl groups.
- **`ketcher-react`**: hotkeys over an item, and the template tool shares its code with them.
