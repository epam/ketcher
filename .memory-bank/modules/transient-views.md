# Transient Views

> Short-lived, purely-visual overlays drawn over the macromolecules canvas — never part of the model, operations, serialization, or undo/redo.

Cross-cutting deep-dive within the macromolecules render layer. Complements [rendering](./rendering.md) (the D3 renderers that draw the persistent model) and [monomer-drag-and-drop](./monomer-drag-and-drop.md) (one of its consumers).

## Responsibility

Render ephemeral interaction feedback on top of (or beneath) the live drawing without touching the model. Every transient view is **read-only**: it recomputes its geometry from parameters and current renderer positions, draws SVG, and disappears when dismissed. Nothing it draws is ever persisted, undoable, or exported.

Current feedback drawn this way includes: the selection rectangle/lasso, bond / angle / distance / group-center snapping guides, the rotation handle, the autochain insertion preview (a ghost of the item that would be added), the amino-acid modification highlight, the line-length highlight, and the **replacement highlight** used by monomer drag-drop replacement.

Flex-mode paste and _Add to Canvas_ also use a structure preview. `PasteTool` renders the detached imported entities once through a separate `RenderersManager`, with its own canvas group and `ViewModel`, and registers that group with `showStructurePreview`. The group shares the active zoom transform and follows the cursor by translation. The live model and history are updated only on placement; destroying the tool discards the preview.

## Structure

- A single **manager** owns two sibling SVG `<g>` layers appended to the zoom canvas group: a **default layer** and a **top layer** (kept raised above everything else). Both live _inside_ the zoom transform, so overlays share the same canvas coordinate space as monomers (angstrom → canvas conversion) and track pan/zoom automatically.
- Each concrete view is a small class extending an abstract **`TransientView`** base, exposing:
  - a static **`viewName`** — a unique key, and
  - a static **`show(layer, params)`** — draws the view into the given layer.

## Lifecycle: show → update → hide

Rendering is **pull-based**:

1. The manager keeps a map of active views keyed by `viewName`. Registering a view stores its `show` function, its params, an optional `topLayer` flag, and optional `onShow` / `onHide` callbacks.
2. **`update()`** clears both layers, then re-runs every active view's `show` into its chosen layer (top or default), invokes each `onShow`, and re-raises the top layer.
3. Paired **`showX` / `hideX`** methods register or remove a view; **both require a following `update()`** to take visual effect. `clear()` removes all views.

Layer updates remove direct children rather than recursively removing every descendant, so a retained structure-preview subtree can be reattached intact. New tools are constructed before old tools are destroyed, so the outgoing tool's `destroy()` cannot clear a preview already registered by its successor — the `preview !== this.structurePreview` guard in `hideStructurePreview` enforces this. Placement removes the preview before rendering live entities, so renderer descendant queries cannot accidentally match preview monomers.

`CoreEditor.cancelPaste()` cancels clipboard work and the placement tool before layout or document changes. `BaseMode` uses an abort signal across clipboard reads, text extraction, and conversion; cancelled requests cannot create a preview or report stale errors. Clearing an old request never clears the controller for a newer request.

Because `update()` fully redraws, views hold no state between frames — they recompute from their params each time. Registering a view under an existing `viewName` replaces the previous one (and runs its `onHide`).

## Public interface (conceptual)

- **`TransientView`** — abstract base (`viewName` + static `show`).
- **`TransientDrawingView`** — the manager, held on the macro editor as `transientDrawingView`. It exposes paired `showX` / `hideX` methods (selection, rotation, the snap guides, autochain preview, modify-amino-acids, line-length highlight, replacement highlight) plus `update()` and `clear()`.
- Concrete views are added by (a) creating a `TransientView` subclass, (b) exporting it from the transient-view barrel, and (c) adding a `showX` / `hideX` pair on the manager.

## Dependencies

- **Zoom tool** — provides the canvas `<g>` the layers attach to and the coordinate transform.
- **Renderers / monomer renderers** — views read their canvas-space centre/position and reuse the shared `<symbol>` body defs.
- **Editor instance + events** — interactions (tools, drag-drop) decide when to show/hide and call `update()`.

## Dependents

- The macro editor and its **select / rotate tools** (selection, rotation, and snapping feedback).
- **Autochain insertion** (the preview ghost).
- **Monomer replacement drag-drop** (the replacement highlight).

## Assumptions & constraints

- Overlays are **purely visual**: no model mutation, no operations, no undo/redo, not serialized.
- **Nothing renders until `update()` runs** — every `showX` / `hideX` must be followed by `update()`.
- Coordinates must be in **canvas space** (angstrom → canvas), matching monomers, because the layers sit inside the zoom transform.
- The **top layer is always raised last**, so views flagged `topLayer` sit above monomers.
