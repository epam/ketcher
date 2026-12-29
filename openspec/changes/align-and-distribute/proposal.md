## Why

Schemes and figures need molecules in line and evenly spaced. In Ketcher that is done by eye, dragging one after the other.

## What Changes

- The context menu of a selection has an _Align_ submenu: left, center, right, top, middle, bottom, and distribute horizontally and vertically.
- Whole molecules move, also when only a part of one is selected.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `selection`: lining up selected molecules and other objects.

## Impact

- **`ketcher-core`**: a new action, and a helper that finds the molecules of a selection.
- **`ketcher-react`**: the context menu and the locale files.
