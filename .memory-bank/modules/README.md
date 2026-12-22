# Modules

Each file in this directory describes a single subsystem of Ketcher.

## Convention

Each module document answers:

- **Responsibility** — What is this subsystem responsible for?
- **Public interfaces** — What does it expose to the rest of the system?
- **Dependencies** — Which modules does it depend on?
- **Dependents** — Which modules depend on it?
- **Assumptions & constraints** — What important rules apply?

## Documented Modules

### Packages (npm workspaces)

- [ketcher-core](./ketcher-core.md) — shared domain, application logic, serializers, renderers
- [ketcher-react](./ketcher-react.md) — micromolecules React UI + integration host
- [ketcher-macromolecules](./ketcher-macromolecules.md) — macromolecules React UI
- [ketcher-standalone](./ketcher-standalone.md) — offline Indigo WASM bundle

### Apps

- [example-app](./example-app.md) — the host app in `example/`: host pages, which page a change needs, dev vs production

### Cross-cutting subsystems (deep dives)

These span multiple packages and are the most valuable parts to understand. They are referenced from [../architecture.md](../architecture.md#deep-dives-the-biggest-most-valuable-parts).

- [editor-engine](./editor-engine.md) — the two editor controllers, tools, events, modes, converter bridge
- [snake-layout](./snake-layout.md) — macromolecule and small-molecule placement in Snake mode
- [rendering](./rendering.md) — Raphael (`ReStruct`) and D3 (`RenderersManager`) pipelines
- [transient-views](./transient-views.md) — ephemeral, read-only SVG overlays (selection, snapping, rotation, previews, replacement highlight)
- [serialization](./serialization.md) — serializers, `FormatterFactory`, `StructService`, `Indigo`
- [operations-history](./operations-history.md) — `Action`/`BaseOperation` and `Command`/`Operation` + undo/redo
- [monomer-library](./monomer-library.md) — loading/caching/merging monomers, RNA presets, library UI
- [monomer-drag-and-drop](./monomer-drag-and-drop.md) — dragging library items onto the canvas (D3 drag, ghost preview, placement, mode differences)
- [i18n](./i18n.md) — `react-i18next` UI-text translation for `ketcher-react`: key convention, language switcher, chemistry-data-vs-UI-text exclusions
- [settings](./settings.md) — `SettingsService`, its two Settings UIs (molecules-mode schema dialog, macromolecules-mode descriptor panel), and the `SettingsManager` bridge into renderers and domain code
