# Proposal

## Why

Macromolecules mode has a much thinner host-app API than molecules mode: there is no way to read a structure as HELM or BILN, build a sense/antisense duplex programmatically, or drive the sequence/snake/library UI (library tab, polymer-type switcher, hide library, monomers-per-line) from code instead of the mouse. A few existing calls also behave inconsistently between modes — `getSdf` throws in macromolecules mode instead of exporting a Molfile V3000, and `setMolecule`/`setFragment` can't be told which macromolecule format, polymer type, or amino-acid letter code to assume. This gap forces integrators (human or AI) to fall back on UI automation for things molecules-mode callers can already do with one call. GitHub issue epam/ketcher#12250 catalogs the gap; this change closes it except for `ButtonsConfig`/`CustomButton` support (issue items 2.6–2.7), which are out of scope here.

## What Changes

- Add `getHELM()` and `getBILN()` read APIs, each rejecting in molecules mode with a mode-specific error.
- Add `getDuplex(senseStrand, options)` to build a sense/antisense duplex from an input strand without touching the live canvas, returning it in KET, Molfile V3000, or HELM; rejects in molecules mode and when no duplex can be formed for the input.
- Add `setMonomersInLine(mode, count)` to set the snake/sequence monomers-per-line setting (the same value the Ruler input edits) from the API, with range/mode validation; rejects outside snake/sequence layout mode.
- Add `setLibraryTab(tab)` to switch the monomer library's active tab (Favorites/Peptide/RNA/CHEM); rejects in molecules mode.
- Add `setPolymerType(type)` to switch the sequence-mode typing-type switcher (Peptide/RNA/DNA); rejects outside sequence layout mode.
- Add `hideLibrary()` (and a corresponding show) to toggle monomer library visibility from the API; rejects in molecules mode.
- **BREAKING** (behavior change, not a removed signature): `getSdf()` no longer throws in macromolecules mode — it returns a Molfile V3000 string there instead, matching "export as MDL Molfile V3000."
- Deprecate `setHelm()` in favor of a macromolecules-mode-aware HELM import path (`setMolecule`, see below); keep it working and mark it `@deprecated` in its doc comment.
- Extend `setMolecule()` and `addFragment()` ("setFragment") with optional format/polymer-type/letter-code hints so callers can load Sequence (RNA/DNA/Peptide, 1- or 3-letter) and FASTA (RNA/DNA/Peptide) content in macromolecules mode without relying on auto-detection.
- Extend the property-calculation API (`calculate()`/`CalculateData`) to work in macromolecules mode for: molecular weight (Daltons), formula, isoelectric point, extinction coefficient, monomer composition (natural-analogue + frequency), hydrophobicity (per-monomer pairs), and melting temperature (with optional ion/oligo concentration parameters); a property that cannot be computed for the input reports a property-specific error instead of throwing a generic one.
- Update `packages/ketcher-core/docs/` (and any other public API reference text) to document every new and changed function.

Out of scope: `generateImage`/`exportImage` behavior (flagged "TO BE DISCUSSED" in the issue), and issue items 2.6–2.7 (`ButtonsConfig`/`CustomButton` in macromolecules mode).

## Capabilities

### New Capabilities

(none — every change extends behavior already owned by one of the two capabilities below)

### Modified Capabilities

- `import-export`: new `getHELM`/`getBILN` read APIs; `getSdf` stops throwing in macromolecules mode; `setHelm` deprecated; `setMolecule`/`addFragment` gain format/polymer-type/letter-code parameters; the Calculated Values / property-calculation API extends to macromolecules mode.
- `macromolecules`: new `getDuplex` API (duplex creation without canvas mutation); new API control points for monomers-per-line, library tab, sequence polymer-type switcher, and library visibility.

## Impact

- `packages/ketcher-core/src/application/ketcher.ts` — the `Ketcher` facade: new methods, parameter extensions on `setMolecule`/`addFragment`, `getSdf` mode check removed, `setHelm` deprecated.
- `packages/ketcher-core/src/application/formatters/*`, `src/domain/serializers/*` — HELM/BILN read paths, duplex construction reusing the antisense-chain logic in `DrawingEntitiesManager`.
- `packages/ketcher-core/src/application/indigo.ts` and `CalculateData`/`CalculateResult` types — macromolecules-mode property calculation.
- `packages/ketcher-macromolecules/src/state/common/editorSlice.ts`, `SettingsManager` (`editorLineLength`) — API-driven monomers-per-line, library tab, polymer-type, library-visibility control need a non-React entry point the facade can call.
- `packages/ketcher-standalone` — re-exports/typings for any new public surface.
- `packages/ketcher-core/docs/` — public API reference.
- No changes to `ButtonsConfig`/`CustomButton` wiring.
