# Proposal

## Why

Users cannot mark a structure as a component of a mixture or formulation, and cannot give it a place in an ordered mixture. Ketcher already knows the Molfile S-group type `COM` (component), but it treats it as unsupported: on import it asks to drop it, it draws no brackets, and the S-Group dialog cannot create or edit it. Issue #10459 asks for a Component option in the dialog; it is the counterpart of the Mixture option (#12775), and Indigo issue epam/Indigo#3773 adds the matching conversions.

## What Changes

- The S-Group Properties dialog gets a `Component` type, placed directly after `Superatom`.
- When `Component` is selected the dialog shows an optional `Component order` field that accepts only positive whole numbers. Apply is allowed with the field empty.
- For a new component the field is prefilled with the highest component order on the canvas plus one. It stays empty when no component on the canvas has an order.
- A component S-group is drawn with brackets. The abbreviation is drawn outside the closing bracket at its lower right: `c` without an order, `c` followed by the order with one, for example `c1`.
- An existing component S-group opens in the dialog with its order and can be changed, cleared, or turned into another type.
- `COM` S-groups from MOL and KET files are loaded without the "Unsupported S-group type" question and are saved again with the same type, atoms and component order.
- Independent of the Mixture change (#12775, PR #12861). Both add entries at the same places, so the one merged second needs a merge by hand.
- Not in this change: the selector label `Component (c)`, which depends on #10457 (PR #12781, not merged); any rule that ties components to mixtures (a component may exist without a mixture, and orders may repeat).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `templates-and-groups`: adds requirements for creating, editing, drawing and round-tripping component S-groups, and adds `Component` to the S-group type list.

## Impact

- `ketcher-core`: S-group data (component order), bracket rendering in both modes, KET schema and KET reader/writer, Molfile V2000 reader and writer (`M  SNC`).
- `ketcher-react`: S-group dialog schema and field, the form converter, the list of supported S-group types, `en`, `es` and `zh-CN` strings.
- File formats: KET gains the S-group type `COM` with an optional component order. Indigo's KET form for components is not published yet (epam/Indigo#3773), so the property name may have to follow Indigo later.
- Macromolecules mode: a component is drawn with brackets and its abbreviation, like the other bracketed types. No other change.
