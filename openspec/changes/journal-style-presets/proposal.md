## Why

Journals ask for drawings in their own style: bond length, line widths, font and label size. Ketcher has a preset for the ACS style only, so authors for other publishers type a dozen values by hand.

## What Changes

- The _Manage Settings_ menu of both modes offers the styles of **RSC**, **Wiley** and **Thieme** next to **ACS**.
- The ACS preset keeps its values. All four are now in one table of presets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings`: the presets that the _Manage Settings_ menu offers.

## Impact

- **`ketcher-core`**: `PRESETS` in the settings schema.
- **`ketcher-react`**: the menu in both Settings dialogs, and the locale files.
