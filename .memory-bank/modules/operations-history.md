# Operations & History

> How every model change is encapsulated for undo/redo.

Cross-cutting deep-dive. Every mutation of model in Ketcher is an operation; the editor never mutates the model in place. There are **two parallel systems** that use different abstractions — one for micromolecules, one for macromolecules.

| Aspect  | Micro (small molecules)                 | Macro (monomers/polymers)             |
| ------- | --------------------------------------- | ------------------------------------- |
| Unit    | Base operation (class, self-inverting)  | Operation (interface)                 |
| Group   | Action                                  | Command                               |
| History | shared stack held by the micro editor   | EditorHistory adapter to that stack   |
| Size    | 32 steps total, including mode switches | same shared limit                     |
| Render  | re-render via the ReStruct pipeline     | re-render via the renderers container |

## Micromolecules: Action + Base operation

- **Base operation** — the base class for every micro operation. It carries a type, a priority, a data payload, and a reference to its inverse operation class.
- **execute** — overridden per operation. It mutates the `Struct` and marks the affected atoms/bonds/items dirty in the render structure so they get re-drawn.
- **perform** — calls `execute`, lazily builds the inverse operation, cross-links the pair, and **returns the inverse operation**. This return-the-inverse contract is the core undo mechanism.
- **invert** — instantiates the operation's declared inverse class and copies the data payload over.
- Inverse pairing is declared per operation category (for example, "atom add" is paired with "atom delete").

There are roughly ninety operation type constants and a numeric priority enum. Priority defines the order in which operations are sorted before being performed (for instance, bond-add runs before atom-delete, and S-group hierarchy operations run last).

**Operation categories** live in subfolders grouped by concern: atoms, bonds, S-groups, fragments, R-groups and their attachment points, reactions, text, images, multi-tail arrows, stereo flags, plus a handful of standalone operations (simple objects, highlights, canvas load, loop move, implicit-H calculation, descriptor alignment, enhanced-flag move).

**Action** groups operations:

- Add operations to the group (skipping dummies) and merge one action into another.
- **perform** — sorts the operations by priority, performs each one, and collects the returned inverse operations into a **new Action** that is returned for undo/redo.

Action factory functions (the `fromXxx(...)` helpers, organized by concern such as atom, bond, S-group, fragment, erase, paste, template, and reaction) each compose an Action from the appropriate operations.

**Micro history** (held by the micro editor):

- A stack of Actions with a pointer, capped at 32 steps.
- **update** — inserts at the pointer (dropping any redo tail), shifts out the oldest entry when over the cap, and advances the pointer to the end.
- **undo** — decrements the pointer, performs the stored Action, **replaces that stack slot with the returned inverse Action**, and re-renders.
- **redo** — the mirror of undo.
- History size is reported as the number of available undo and redo steps.

## Macromolecules: Command + Operation

- **Operation** is an _interface_ (not a class): an optional priority, a required `execute` and `invert` (each taking the renderers manager), and optional after-all-operations hooks. **Each operation implements both directions itself** — there is no declared inverse class.
- Example: a "monomer add" operation takes model add/delete callbacks; its `execute` re-adds the model and tells the renderers manager to add the monomer, while its `invert` deletes the model and tells the renderers manager to remove it.

**Macro operation categories:** monomers, polymer bonds, drawing entities, core atoms/bonds/reactions/S-groups, monomer-to-atom bonds, monomer creation, and editor modes.

The macro operations that the drawing-entities manager builds live in `domain/operations/`, beside `Command` and `Operation`, and call the renderers only through the renderers manager they receive (see [the ADR](../adr/2026-11-03-macro-operations-live-in-domain.md)). The mode-reinitialize operation stays in the application layer because it drives the editor's mode; the manager gets it from its editor port. The micro operations, the monomer flip/rotate/shift operations, and the monomer-creation operations stay in `application/editor/operations/`.

**Command** groups operations:

- Add and merge operations, and configure how the undo direction is ordered (reversed and/or priority-sorted).
- **execute** — runs each operation's `execute`, reinitializes the view model, runs the after-all-operations hooks, then runs post-render methods.
- **invert** — builds the operation list (reversed and/or priority-sorted per its flags), runs each operation's `invert`, then the same post-steps.

**EditorHistory** (macro):

- An instance per CoreEditor, released on teardown.
- In the combined editor, `EditorHistoryAction` adapts Command inversion/execution to the micro editor's Action stack. Macro-only core consumers retain a local Command stack.
- **update** — either merges into the latest Command or inserts at the pointer, shifting out the oldest when over the cap.
- Sequence edits append a reversible `SequenceIdsResetOperation` to the same Command. It clears imported sequence IDs on the affected covalently connected monomers, while newly imported independent sequences and non-sequence changes retain their IDs.
- **undo** — decrements the pointer, inverts the Command, unselects all entities, and re-renders. **The same Command object is re-invoked** — unlike micro, which swaps in the inverse Action.
- **redo** — the mirror, re-executing the Command.
- **subscribe / getSnapshot** — expose a cached, immutable history pointer and stack length to external-store consumers. Subscribers are notified by model changes and the associated Ketcher change event; unsubscribe removes both event handlers.

**Mode transitions**:

- A transition is one `EditorHistoryAction`, restoring the original micro Struct, macro DrawingEntitiesManager, and layout mode rather than converting them again.
- Micro-to-macro conversion works on a clone so scaling and conversion cannot invalidate earlier micro operations. Restored macro commands retain their original model references.
- `CoreEditor` sets the restored editor type before notifying the UI, making the resulting mode-switch effect a no-op instead of a second conversion/history entry.

**Monomer wizard saves**:

- The molecules editor merges the wizard result into a detached clone of the unselected structure, remapping external bond endpoints to the clone's atom IDs.
- The clone explicitly includes attachment groups whose member atoms survive. Their endpoint IDs share the atom-ID mapping so haptic bonds remain connected after cloning.
- The final canvas-load action swaps from the untouched original `Struct` to the merged result. Keeping the original instance intact preserves both the wizard's undo step and earlier history entries.
- Before loading the merged clone, fragment stereo-atom lists are refreshed from atom stereo labels so imported stereocenters retain their flags without resetting flag positions.
- Returning from a macro wizard session clears the temporary molecules canvas without adding a history entry or clearing the shared history.

**Standard macro mutation pattern** (repeated across the editor, modes, and tools): get the editor's history adapter, build a Command from a drawing-entities-manager method, then hand the Command to both the history and the renderers container. The drawing-entities manager is the factory that produces Commands, and it is where the vast majority of Command construction happens.

## Assumptions & constraints

- UI/tools must never mutate `Struct` or the drawing-entities manager directly — always go through an Action/Command.
- The combined history caps at 32 steps across both modes.
- Micro inverts by swapping the stack slot for the returned inverse Action; macro re-invokes the same Command with execute/invert.
- See [editor-engine](./editor-engine.md) for who triggers these and [rendering](./rendering.md) for what re-rendering does.
