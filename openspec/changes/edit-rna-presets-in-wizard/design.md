## Context

Canvas selection and RNA Builder records use different representations. The wizard needs the exact component definitions, their attachment points, and the original canvas targets. See the [proposal](proposal.md) and [behavior delta](specs/macromolecules/spec.md).

## Goals / Non-Goals

- Share composition recognition and validation across menu entry points.
- Preserve source definitions, including when a new version keeps the original Code.
- Keep the existing RNA Builder entry points. Component autorecognition is tracked in [#8950](https://github.com/epam/ketcher/issues/8950).

## Decisions

1. Recognize compositions in Core from selected template identities and internal attachment-point connections. Keep preview compatibility for older imported templates at the UI boundary. Only exact composition matches identify instances for editing or replacement.
2. Keep the monomer request contract and use a distinct RNA preset request containing the source, component definitions, and canvas targets. The wizard retains the previous document, selection, layout, and history while editing detached component structures.
3. Give each saved version a unique KET group ID. Reuse unchanged component references where the version can still be distinguished. Store new definitions under separate references and keep preset-owned components outside the standalone monomer index. Legacy RNA Builder records can continue to resolve by name.
4. Track alias ownership so versions with unchanged Code can share inherited aliases without permitting unrelated alias collisions. Recognize compatible cached Builder records only when their complete alias sets agree on ownership. Supply request-local aliases during structure conversion without mutating canonical definitions.
5. Prepare canvas and library changes before publication. Apply replacements as one canvas history operation and restore the prior editor mode on success. A precommit error rolls back the canvas application and leaves the wizard available for retry. Canvas Undo reverses the replacements and keeps the saved library entry.

## Risks / Trade-offs

- Code alone cannot distinguish versions when both are visible in the library. Use exact group and component references for rendering, storage, and edit targets.
- Several tabs or editors can publish into the same local storage. Preset and monomer updates share an origin lock when the browser provides one. Validate against the current journal before applying a preset to the canvas and recheck it before persistence. Replay validates each batch and skips invalid batches while preserving the original journal.
- A temporarily replaced library can omit the source of a stored new-code version. Keep sufficient source data in the journal to restore the version when replay can validate it.

## Migration Plan

Read existing library records in place and use the stored identities where present. Write new versions through the scoped preset update path. Rolling back the feature leaves any records it saved in browser storage.
