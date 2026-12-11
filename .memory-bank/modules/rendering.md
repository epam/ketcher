# Rendering

> The two rendering pipelines that turn the domain model into on-screen graphics.

Cross-cutting deep-dive. Both pipelines live under the core package's render layer but are entirely separate.

## Responsibility

Convert domain entities into SVG without ever mutating the model. A renderer only _reads_ entity state; all changes go through operations (see [operations-history](./operations-history.md)) which then trigger a re-render.

|                | Micromolecules                                  | Macromolecules                                |
| -------------- | ----------------------------------------------- | --------------------------------------------- |
| Draw library   | Raphael                                         | D3                                            |
| View-model     | render-structure + per-entity wrappers + visels | per-entity renderer subclasses                |
| Update trigger | render update → render-structure update cycle   | renderers-manager update, driven by a Command |
| Dirty tracking | mark atom/bond/item into "changed" maps         | operations add/move/delete renderers directly |
| Z-order        | a fixed layer map (Raphael rect anchors)        | D3 append order + raise-to-front              |
| Modes          | single                                          | Flex / Snake / Sequence                       |

Both dispatch a debounced (~250 ms) `renderComplete` window event. In micro mode,
the editor also dispatches it after drawing an S-group or data-label hover. In
macro mode, the S-group renderer dispatches it after drawing the hover.

## Micromolecules rendering (Raphael)

MVC layering: `Struct` (model) → a render-structure view-model → Raphael paper (SVG). Each domain entity gets a companion wrapper owning a **visel** (a set of Raphael paths plus bounding boxes).

The render object owns the paper, viewBox, zoom, and connection table. There are wrappers for every entity type — atoms, bonds, S-groups (brackets/labels), reaction arrows and pluses, fragments, R-groups and their attachment points, data S-group data, enhanced flags, loops, simple objects, text, images, and multi-tail arrows — all sharing a common base wrapper.

### The render-structure update cycle

1. Recompute the set of visible atoms/bonds (hiding contracted functional groups and leaving groups).
2. Mark changed items into the "changed" maps (all items when a full re-render is forced).
3. Clean connected components and empty fragments.
4. Clear the visels of changed items (removing their Raphael paths).
5. Rebuild half-bonds/neighbors (everything on a forced pass, otherwise only near changed atoms).
6. Reassign connected components and re-verify/update loops.
7. Run the "show" pass that draws all entities.
8. Clear the marks.

Selection is drawn on dedicated selection/info layers. The layer map fixes z-order from low to high: background, images, selection plate, selection points, hovering, atoms, bond skeleton, warnings, data, additional info, indices.

### Editor integration

The render object is constructed by the micro editor. Operations mutate `Struct` and mark the render-structure dirty; after an action the render update re-shows only the marked items.

## Macromolecules rendering (D3)

Each drawing-entity subclass gets a renderer subclass that draws D3 selections into the SVG canvas. A renderers manager orchestrates create/update/delete in response to a Command.

There is an abstract base renderer, an abstract base for monomer renderers, and concrete monomer renderers for each monomer type (peptide, CHEM, sugar, phosphate, RNA base, ambiguous, unresolved, unsplit nucleotide). Other renderers cover atoms, bonds, S-groups, reaction arrows and pluses, multi-tail arrows, monomer-to-atom bonds, and stereo flags. A factory maps a monomer to its entity class, renderer class, and monomer class.

### The renderers-manager update cycle

1. Reinitialize the view model - enriched model with precalculated values needed for further rendering and calculations .
2. Execute the Command: each operation's `execute` calls the matching manager method (add/move/delete monomer, add polymer bond, add atom, and so on).
3. Run post-render methods — recompute monomer enumeration when flagged and render aromatic circles e t c.
4. Notify that rendering is complete.

Convex aromatic circles use the shared `BondWidth` from `BondPathRenderer/constants`, matching the surrounding atomic bond paths.

Monomer add uses the factory to pick the renderer class; bond add uses a polymer-bond renderer factory. Coordinates are stored in angstroms in model and converted to pixels in the renderer layer. Monomer bodies reference shared `<symbol>` defs via `<use href>`.

### Polymer-bond rendering

A factory chooses the bond renderer: hydrogen bonds always use the Snake-mode renderer; other bonds use Flex or Snake according to the editor mode.

- The Flex renderer draws a straight line/path.
- The Snake renderer draws orthogonal "snake" paths and also renders hydrogen bonds (dashed). There is **no standalone hydrogen-bond renderer**.
- Vertical side connections between matching attachment points at the starts of separate backbone chains use left-edge anchors. R2–R2 and hydrogen bonds between the last monomers of separate backbone chains use right-edge anchors for outer routes. These routes share rounded bends and are positioned relative to the snake backbone return. Overlapping route spans on the same side receive separate lanes; non-overlapping spans can reuse lanes. The paired single-nucleotide exception shifts the whole antisense nucleotide right during Snake layout and uses facing phosphate anchors only when both horizontal and vertical gaps fit two corner radii. Otherwise it uses the right outer route, with a loop above nearly level endpoints, as specified in [Macromolecules](../features/macromolecules.md#requirement-closed-chain-connections-in-snake-mode).

The canvas matrix stores the monomer-to-chain map once for its layout snapshot. Snake bond routing reuses that map for endpoint angles, paths, and lane planning. The renderers manager computes the leftmost monomer edge lazily and reuses it until view-model reinitialization starts the next render phase. Monomer addition, deletion, movement, and redraw also invalidate routing geometry before immediate operation rendering, including undo/redo. Bond addition and deletion queue lane updates without rebuilding the plan for each bond in a batch. After these operations settle, the manager clears the lane plan and compares candidate routes with their final paths. Only routes whose final path changed are redrawn, including unselected routes that share a changed baseline; unchanged overlap groups retain their SVG elements. A view-model refresh alone preserves the lane cache.

### Sequence rendering

- A **static** sequence orchestrator builds a sequence view model, shows nodes, shows bonds, and attaches delegated events. It manages the caret, two-stranded (sense/antisense) rows, and "new sequence" buttons.
- A factory maps each sequence node to a concrete sequence-item renderer (nucleotide, nucleoside, peptide, CHEM, phosphate, empty, backbone, ambiguous, …).
- A base sequence-item renderer draws one monospaced symbol plus background, counter, caret, and spacer.
- The sequence view model reserves sense columns only for hydrogen-bonded partners in antisense chains that meet its pairing criteria, even before those chains are processed. Other hydrogen bonds, such as a connection to a standalone base without sugar, do not reserve columns. Unpaired antisense overhangs, including terminal phosphates, use additional columns rather than occupying reserved positions.

### Transient overlays

On top of the persistent D3 drawing, the macro editor draws **transient views** — ephemeral, read-only SVG overlays for selection, snapping, rotation, insertion previews, and the drag-drop replacement highlight. They live in their own layers inside the zoom canvas and are never part of the model or undo history. See [transient-views](./transient-views.md).

## Assumptions & constraints

- Renderers never mutate the model.
- Micro uses diff-based dirty marking; macro relies on the executing Command to touch exactly the affected renderers.
- The macro canvas comes from the zoom tool.
- One of the goals is to get rid of Raphael and move to D3 for all rendering, but the micro editor is still Raphael-based.
