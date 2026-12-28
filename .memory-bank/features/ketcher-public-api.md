# Ketcher Public API

## Purpose

Host applications embed Ketcher as a library and need a stable, typed JavaScript/TypeScript surface to drive the editor programmatically: importing/exporting chemical structures, controlling the view, reading/writing settings, subscribing to change/library events, and driving macromolecules-specific operations — all without going through the UI.

The full, user-facing description of this surface — every method's signature, parameters, return type, throw/reject conditions, and usage examples — is maintained in [documentation/api.md](../../documentation/api.md) and is not duplicated here. This file records the surface as a product feature: what it is for, and the cross-cutting guarantees and limitations that hold across it. A behavior change to any documented method updates documentation/api.md directly; it folds into this file only if it changes one of the cross-cutting statements below.

## Requirements

### Requirement: One typed public API surface

The system SHALL expose chemical-structure import/export, editor operations, view control, settings management, event subscription, and macromolecules-mode-specific operations through the `Ketcher` facade (`ketcher.<method>`), documented in full in [documentation/api.md](../../documentation/api.md).

#### Scenario: Calling a documented API method

- **WHEN** a host application calls a method documented in documentation/api.md
- **THEN** it behaves exactly as documented there, including its parameters, return type, and thrown/rejected errors

### Requirement: Macromolecules-only operations are mode-gated

The system SHALL reject or throw from a macromolecules-only API method (for example `getHELM`, `getBILN`, `getDuplex`, `calculateMacromoleculeProperties`, `setLibraryTab`, `setPolymerType`, `hideLibrary`, `circularLayoutMonomers`) with the error message documented for that method when it is called while macromolecules mode — or, for a layout-mode-specific call, the required layout mode — is not active, and SHALL leave the canvas and undo history unchanged.

#### Scenario: Calling a macromolecules-only method outside macromolecules mode

- **WHEN** a host application calls a macromolecules-only API method while molecules mode is active
- **THEN** the call throws or rejects with the error message documented for that method in documentation/api.md
- **AND** no canvas or undo-history change occurs

## Guarantees

- Every export method and most other asynchronous operations return a `Promise`; errors surface as thrown exceptions or rejected promises, never as a silent no-op.
- `getKet` is the one export guaranteed to work in both molecules and macromolecules mode, since KET is Ketcher's native format for both.
- `setHelm` continues to work as a deprecated alias of `setMolecule(helmStr, { format: 'HELM' })`.
- `getDuplex` builds and returns its result without mutating the live canvas, its selection, or its undo history.

## Limitations

- See documentation/api.md's per-method "Throws" notes for format- and mode-specific restrictions (for example reaction-only methods, macromolecules-only methods).
- This file does not restate per-method behavior; a method's behavior lives in documentation/api.md and, where it is also user-observable through the UI, in [import-export](./import-export.md) or [macromolecules](./macromolecules.md).

## Related

- Full API reference: [documentation/api.md](../../documentation/api.md)
- Implementation: [ketcher-public-api](../modules/ketcher-public-api.md)
- UI-facing counterparts: [import-export](./import-export.md), [macromolecules](./macromolecules.md), [settings](./settings.md)
