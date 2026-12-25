# Proposal

## Why

Snake-mode side-chain bond rendering currently concatenates SVG `H`/`V`/`L` and relative quadratic `q` commands imperatively inside `SnakeModePolymerBondRenderer.appendSideConnectionBond`, mixing stale grid directions with live pixel endpoints and hardcoded downward bends (`dy = 1`). This causes backwards rounded corners during monomer drags (#4996), 350 existing backwards corners at rest in dense layouts where lanes overflow row gaps, swapped endpoints inside `LinkerSequenceNode` chains, inconsistent inter-row corridor baselines (#5081), missing outer left/right routing for `R1–R1` chain starts (#5069) and `R2–R2` chain ends (#5070), and four conflicting open PRs (`#12659`, `#12686`, `#11496`, `#12539`) patching the same method for one specification (#3532). Replacing the imperative path builder and four-pass matrix offset calculation with a unified domain-to-polyline routing pipeline resolves all four issues coherently from a clean slate.

## What Changes

- **Stage 1 (PR 1 — Unified polyline router, interval-graph lane allocator, and `#4996`):**
  - Replace `CanvasMatrix`'s four-pass `xOffset`/`yOffset` calculation with a single pure interval-graph corridor lane allocator (shortest-span-innermost) shared across corridors, resolving inconsistent neighbor-row baselines (#5081's offset root cause).
  - Replace imperative SVG string concatenation in `appendSideConnectionBond` and `SideChainConnectionBondRendererUtility` with a two-stage pipeline: pure orthogonal waypoint generation (`Point[]`) from domain route metadata + live monomer positions, followed by a shared `pointsToRoundedSvgPath` builder (`r = 5` quadratic corners, auto-clamped to half adjacent segment length and collapsing degenerate segments) so backwards corners are geometrically impossible across vertical, horizontal/sideways, and same-row drags (#4996).
  - Add defensive lane clamping/compression in the router so dense lanes never invert or enter monomer boxes when row/column gaps are tight.
  - Fix the `LinkerSequenceNode` endpoint-swap defect by matching `firstCell.monomer === polymerBond.firstMonomer` instead of `firstCell.node?.monomers.includes(...)`.
  - Derive `getSideConnectionEndpointAngle(monomer)` directly from the first/last segment of the routed polyline so attachment-point orientations always match the rendered path.
  - Make `SnakeModePolymerBondRenderer.moveStart()` / `moveEnd()` (and entity rotation) handle side-connection `<path>` bonds safely without triggering `assert(this.hoverLineAreaElement)`.
  - Route all three existing `appendSideConnectionBond` bond categories—covalent side-chain bonds (`#43B5C0`), overlapped backbone bonds (`isSideChainLikeBackbone`, `#333333`), and Snake-mode `HydrogenBond`s (dashed `#333333`; straight dashed line in Flex mode)—through the unified router while leaving regular non-overlapped snake backbone (`appendSnakeBond`) intact.
- **Stage 2 (PR 2 — Outer left/right routes for `#5069` and `#5070`):**
  - Add symmetric `outer-left` and `outer-right` route types strictly matching Spec #3532 Rules 3 & 4: `R1–R1` between first positions of distinct chains on different rows routes left (#5069); `R2–R2` between last positions of distinct chains on different rows routes right (#5070), including single-monomer chains (`first === last`).
  - Handle unequal chain lengths by routing clear of the leftmost/rightmost occupied column across the spanned rows (including intervening rows), using uniform `3px` lane spacing across all interior and outer corridors.
  - During monomer drag, adapt only the dragged monomer's own connected outer bonds' `outerX` against the static baseline (no cross-bond invalidation during drag).
  - Explicitly exclude `#5070`'s out-of-spec expansions (`R2–R3` / H-bond right routing, arbitrary `AP===AP` left routing, same-chain left detour, paired single-nucleotide shift).
  - Re-enable E2E test cases `3.1`–`3.7` and `4.1`–`4.7` in `side-chain-connections.spec.ts`.
- **Stage 3 (PR 3 — Dynamic row-height reservation for `#5081` & dynamic RNA wrap calculation):**
  - Expand individual Snake layout row gaps in `applySnakeLayout` on demand only when a gap's assigned corridor lane count exceeds the default clearance, keeping default `60` / `142` / `292` px row steps for normal layouts and fixed `SnakeLayoutCellWidth = 60` column widths (with router clamping for dense vertical lanes).
  - Replace hardcoded `RNA_ANTISENSE_CHAIN_VERTICAL_LINE_LENGTH` (`20`) and `RNA_SENSE_CHAIN_VERTICAL_LINE_LENGTH` (`210`) in `SnakeModePolymerBondRenderer` with dynamically computed clearances from actual row/duplex Y coordinates so backbone wraps never collide with monomers or each other when row gaps expand.

## Capabilities

### New Capabilities

- `snake-side-chain-bond-routing`: Unified orthogonal routing, non-overlapping corridor lane allocation, outer left/right `R1–R1`/`R2–R2` routing, live-endpoint drag adaptation with guaranteed valid rounded corners, derived attachment-point endpoint angles, and on-demand dynamic row-height reservation for side-chain connections in Snake mode (Spec #3532).

### Modified Capabilities

None. Existing `.memory-bank/features/` files do not currently specify side-chain bond routing requirements (`macromolecules.md` covers only high-level Snake auto-layout). Cross-links in `macromolecules.md` and module updates (`rendering.md`, `snake-layout.md`) will be folded in at archive time.

## Impact

- **`packages/ketcher-core`** (all production changes are confined to this package):
  - `domain/entities/canvas-matrix/` (`CanvasMatrix.ts`, `Cell.ts`, `Connection.ts`, plus new pure route-classification and interval-graph lane-allocator modules): stays strictly pixel-free (Invariant A4), exposes clean per-bond route plans and per-gap lane counts.
  - `application/render/renderers/PolymerBondRenderer/` (`SnakeModePolymerBondRenderer.ts`, `SideChainConnectionBondRendererUtility.ts` replaced/evolved into pure polyline waypoint builder + `pointsToRoundedSvgPath`): thins `SnakeModePolymerBondRenderer`, preserves all DOM `data-*` attributes, `polymer-bond-body` class/D3 `__data__`, `isSnake`, and `instanceof SnakeModePolymerBondRenderer`.
  - `domain/entities/DrawingEntitiesManager.ts`: PR 3 computes per-row extra gap height in `applySnakeLayout` before constructing the undoable move `Command` (preserving Invariants A2 and B1) and ensures rotation uses `createDrawingEntityMovingCommand` safely.
  - Unit tests in `packages/ketcher-core/__tests__/` (new pure tests for lane allocator, route classification, polyline rounding, drag inversions, endpoint angles, and row-gap expansion; replaces the legacy white-box `SideChainConnectionBondRendererUtility` regex test).
- **`ketcher-autotests`**:
  - Broad intentional Playwright PNG snapshot updates across Snake mode (optimizing for clean unified geometry, fixing the 350 existing rest-state backwards corners, and re-enabling `side-chain-connections.spec.ts` cases `3.1`–`3.7` and `4.1`–`4.7`).
- **Open PRs superseded**: `#12659` (`#4996`), `#12686` (`#5069`), `#11496` (`#5070`), and `#12539` (`#5081`) will be paused/superseded by the three staged PRs from this change.
- No public API breaking changes, no new dependencies, and no KET/MOL serialization format changes.
