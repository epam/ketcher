# Design

## Context

- `SGroup.TYPES` already lists `COM`, and the Molfile reader accepts it, but its post-load handler is an empty placeholder, the Molfile writer has no entry for it (saving throws), the KET schema and the renderers' lists of bracketed types do not include it, and `supportedSGroupTypes` in `ketcher-react` leaves it out, which triggers the "Unsupported S-group type" question.
- The Mixture change (#12775, PR #12861) adds the same pieces for `MIX` / `FOR`: a dialog entry, a mapping in the form converter, an abbreviation helper on `SGroup`, a case in both renderers, the KET type enum, and the Molfile V2000 handlers. This change does not depend on it; the two touch the same lines, so the one merged second needs a merge.
- Multiple group (`MUL`) is the closest existing type for the field: one integer in `data.mul`, an integer input in the dialog, a number at the lower right of the closing bracket. Its field is required and has a fixed default; the component order is optional and its default depends on the canvas.
- Molfile V2000 stores the order in `M  SNC` (S-group component numbers); V3000 stores it in `COMPNO`. Ketcher reads and writes V2000 itself and has no `SNC` handling today; V3000 goes through Indigo.

## Goals / Non-Goals

**Goals:**

- One S-group type `COM` with one optional number, stored the same way in the model, KET and Molfile.
- Reuse what exists: the bracket drawing of both renderers and the generic Molfile save and load.

**Non-Goals:**

- Selector labels with abbreviations (#10457).
- Rules between components and other S-groups: no check that a component is inside a mixture, no check for repeated orders, no renumbering when a component is deleted.
- Any Indigo change.

## Decisions

1. **Model: type `COM`, order in `data.componentOrder`** (a positive integer, or absent). Alternative: reuse `data.subscript` or `data.mul`. Rejected: both have a meaning for other types and default values that would show up as an order.
2. **Dialog: one schema entry `COM`** after `SUP`, with an optional integer property `componentOrder` (`minimum: 1`, no `default` in the schema, not in `required`). The dialog type equals the S-group type, so `fromSgroup` / `toSgroup` need no type mapping, only the handling of an empty value in decision 3.
3. **Empty field.** An empty input must mean "no order", not an invalid integer. `toSgroup` drops `componentOrder` when it is empty, and the field has to validate as empty-or-integer. How the form treats an empty integer input today is checked first in the implementation (task 2.1); if it reports an error, the Component field gets its own empty-to-absent conversion and no other field changes.
4. **Suggested order.** The highest order among the `COM` S-groups of the structure plus one is computed when the dialog is opened for a new S-group and passed to the dialog as a parameter, the way `selectedSruCount` is passed today. The dialog uses it as the initial value of `componentOrder` when the user selects `Component`. For an existing S-group no suggestion is passed. Alternative: compute inside the dialog from the editor. Rejected: the dialog has no access to the structure, and the existing parameter path does.
5. **Upper limit 999.** `M  SNC` has a three-character number field, so a larger order cannot be written to Molfile V2000. The dialog refuses values above 999. A file is not refused for its order: the KET schema only requires an integer, and the KET and Molfile readers load a component whose order is outside 1 to 999 as a component without an order (Molfile V3000 allows larger values, and Indigo passes them on in KET). Alternative: no limit, and fail on save. Rejected: the user would lose the value only when saving.
6. **Abbreviation.** A helper on `SGroup` returns `c` or `c<order>`; both renderers set it as the lower-right text.
7. **KET: `type: "COM"` with `atoms` and an optional `componentOrder`.** Indigo's KET form is not published (epam/Indigo#3773). The name follows the dialog label and Ketcher's camelCase KET properties; it is the cheapest part to change later.
8. **Molfile V2000:** post-load and save reuse the generic handlers. The reader gets a case for `SNC` that sets `data.componentOrder`; the writer writes one `M  SNC` line for each component with an order. V3000 goes through Indigo; whether the bundled Indigo keeps `COM` and `COMPNO` is checked in the app (task 3.3).
9. **Editing replaces the group** through the existing add-then-delete path, so undo and redo need no new operation.

## Risks / Trade-offs

- [Indigo picks another KET name for the order] → only the KET reader, writer and schema change; covered by one round-trip test. Files saved before that would need the old name to be read as well.
- [The bundled Indigo drops `COM` or its order in V3000 and in Indigo-backed actions such as Layout] → checked in the app; if it does, it is recorded as a limitation until epam/Indigo#3773 is done, and the V3000 scenario is narrowed to what holds.
- [An optional integer field is new for this form] → unit tests cover: empty is valid, `0` / negative / fraction / text are invalid, a cleared suggestion gives no order.
- [A stale suggested value after the user switches type back and forth] → the suggestion is the initial value only; a unit test covers switching from Component to another type and back.
- [Merge order] → this change and the Mixture change (PR #12861) add entries at the same places (type list, renderer cases, KET enum, Molfile handlers, translations); whichever is merged second has to be merged with the first by hand. When both are in, `Component` is listed directly after `Superatom` and before `Mixture`.

## Open Questions

- The issue says the next order is suggested "when Component order is specified". This design reads it as: suggest highest + 1 as soon as any component on the canvas has an order, and leave the field empty otherwise. If the intent is different (for example, suggest 1 for the first component), only decision 4 changes.
