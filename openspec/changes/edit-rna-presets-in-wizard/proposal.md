## Why

Users need to open a composition from the canvas or a preset from the library directly in the Monomer Creation Wizard. This gives them access to component structures and attachment points for the workflows in [#9371](https://github.com/epam/ketcher/issues/9371).

## What Changes

- Offer Create Preset or the two preset edit actions for supported canvas selections.
- Load the selected components and preset properties into the wizard. Return to the original editor mode when the wizard closes.
- Save single-instance edits and all-instance edits as separate preset versions, with the alias behavior defined for each action.
- Rename the existing RNA Builder actions and add direct wizard actions to the preset library menu.

## Capabilities

### New Capabilities

### Modified Capabilities

- `macromolecules` adds wizard-based creation and editing of RNA presets from the canvas and library.

## Impact

- `ketcher-core` recognizes supported selections, matches exact preset versions, and validates scoped library updates.
- `ketcher-macromolecules` and `ketcher-react` expose the menu actions and coordinate wizard loading, saving, and canvas replacement.
- Preset versions persist through the existing monomer library and RNA Builder storage paths.
