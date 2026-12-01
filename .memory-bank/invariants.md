# Invariants

> What must never be broken?

These are architectural and domain rules that must always remain true. Unlike implementation details, invariants define the contracts that all future changes must preserve.

---

## Domain Invariants

**D1 — Attachment point uniqueness per monomer**
Each attachment point on a monomer (R1, R2, …) may be occupied by at most one `PolymerBond` at any given time. Attempting to connect a second bond to an already-occupied attachment point is invalid.

**D2 — PolymerBond always has two distinct endpoints**
A `PolymerBond` always connects exactly two different monomers. Self-bonds are not valid.

**D3 — Monomer library identity**
A standalone monomer in the library is uniquely identified by the combination of `(MonomerName, MonomerClass)`. Alias collisions across standalone monomers (HELM alias, BILN alias, IDT aliases) are rejected at insert time and must never exist in the standalone monomer index.

RNA preset versions and their owned components use exact template references and must not overwrite existing definitions. Owned components remain outside the standalone monomer index. A version saved with unchanged Code may retain aliases in their original fields when the colliding presets share an alias owner. A cached RNA Builder preset can inherit that owner when its complete set of aliases matches the library and all matches agree on ownership. New alias collisions remain invalid.

**D4 — RNA preset class constraint**
`MonomerGroupTemplate` entries in the library must have class `RNA`. Non-RNA monomer group templates are not handled.

---

## Architectural Invariants

**A1 — Renderer never mutates the model**
Renderers (Raphael `ReStruct` and D3 `RenderersManager`, including the `SequenceRenderer` renderers) are read-only consumers of the domain model. They must never call mutation methods on `Struct`, `DrawingEntitiesManager`, or any entity directly. Enforced by the `ketcher-invariants/renderer-no-model-mutations` lint rule over `application/render/**` (review-harness plan, Phase 3.1); direct `Struct` mutations stay a review-lens concern. SequenceRenderer violations that predate the rule are allowlisted in `ALLOWED_MODEL_MUTATIONS`.

**A2 — All model mutations go through Command + BaseOperation**
Every change to `DrawingEntitiesManager` or `Struct` must be encoded as a `Command` containing `BaseOperation` objects with `execute()` and `invert()`. Direct mutations outside this pattern break undo/redo.

**A3 — Macromolecule commands enter the shared undo/redo history**
History must be updated via `EditorHistory.update(command)` after every undoable macro operation. In the combined editor, it adapts commands to the same 32-step stack as micro edits and mode switches; history must not be cleared on mode transitions.

**A4 — domain layer has no rendering or React imports**
The `packages/ketcher-core/src/domain/` directory must not import from `application/render/`, `application/editor/` (except types), React, or any UI framework. It must remain a pure TypeScript domain layer.
Existing runtime violations are allowlisted in `scripts/eslint-invariants-rules.mjs` (`ALLOWED_DOMAIN_IMPORTS`) and flagged by the `ketcher-invariants/domain-no-application-imports` lint rule (review-harness plan, Phase 3.1, enforced by CI). The rule applies to new code: a change may remove a violation but must not add one.

**A5 — ketcher-core has no React dependency**
`packages/ketcher-core` must not declare React as a dependency. It is a framework-agnostic library consumed by React packages.
Enforced by the `ketcher-invariants/ui-imports-in-core` and `ui-deps-in-core` lint rules (review-harness plan, Phase 3.1). The existing `react-device-detect` import is accepted debt: `react-device-detect` declares `react` as a peer dependency, so the imports are allowlisted in `scripts/eslint-invariants-rules.mjs` (`ALLOWED_UI_IMPORTS`) and new ones are flagged.

**A6 — Single Ketcher instance per ketcherId**
The `ketcherProvider` registry enforces at most one `Ketcher` instance per `ketcherId`. Code must use `ketcherProvider.getKetcher(id)` to retrieve instances — never store raw `Ketcher` references in module-level variables without going through the provider.

**A7 — Only KET and MOL V2000 are parsed client-side for user-facing file I/O**
`FormatterFactory` (`packages/ketcher-core/src/application/formatters/formatterFactory.ts`) routes only KET and plain MOL V2000 (within V2000's size/query-property limits) to a local, client-only formatter. Every other format — SMILES/SMARTS, InChI, CML, CDX/CDXML, RXN, **SDF**, FASTA, HELM, IDT, BILN, AxoLabs, MOL V3000, and out-of-limit MOL V2000 — falls through to `ServerFormatter`, which delegates to Indigo and returns a KET document or a structured error. Client-side handling of those formats must consume Indigo's KET/error output — never patch a client-side parser for the source format to fix an import bug.

A local `SdfSerializer` also exists, but `FormatterFactory` never selects it — the SDF format case always resolves to `ServerFormatter`. `SdfSerializer` is used only to load Ketcher's bundled static template libraries (functional groups, salts/solvents, RNA presets) at startup, not for user-initiated SDF import/export.

**A8 — Each editor owns its resources**
A page may hold several editors, and one editor may mount many times (React `StrictMode`, a host that shows and hides it). A resource an editor creates (struct service, Web Worker, timer, global listener) belongs to that editor: no other editor shares it, and the editor releases it when it unmounts. A module-level cache of such a resource breaks the first rule. Verify a change here on the host pages in [modules/example-app.md](modules/example-app.md).

---

## Behavioral Invariants

**B1 — Undo preserves document consistency**
After any number of undo/redo operations, the canvas must be in a valid state where all attachment points, bonds, and chain references are consistent.

**B2 — Format round-trip fidelity for KET**
Serializing the current canvas to KET and immediately deserializing it must yield a functionally equivalent structure. The KET format is the lossless round-trip format.

**B3 — Chemistry vocabulary is never localized**
Element symbols, bond-type names (as shown in the bond toolbar/context menu), MDL/SDF format codes, and numeric/valence notation must remain identical text regardless of the active UI language. Only UI chrome (labels, dialog titles, tooltips, messages) is translated. See [modules/i18n.md](./modules/i18n.md).
