# Design

## Context

See [proposal.md](./proposal.md) for motivation and superseded PRs (`#12659`, `#12686`, `#11496`, `#12539`).

Current architecture and constraints discovered in the codebase:
- **Domain grid (`packages/ketcher-core/src/domain/entities/canvas-matrix/`):** `CanvasMatrix` maps monomers from `snakeLayoutMatrix` (`cell.x = col`, `cell.y = row`), builds Manhattan `Cell[]` walks in `polymerBondToCells` for bonds matching `isSideChainConnection || isOverlappedByMonomer`, and runs four imperative offset passes (`fillConnectionsOffset(180)`, `fillRightConnectionsOffset()`, `fillConnectionsOffset(0)`, `fillConnectionsOffset(90)`). `CanvasMatrix` lives in `domain/`, so **Invariant A4** forbids importing pixel sizes or renderers from `application/render/`.
- **Layout (`packages/ketcher-core/src/domain/entities/DrawingEntitiesManager.ts`):** `applySnakeLayout()` positions all monomers first using fixed row steps (`60` plain, `142` RNA, `292` sense+antisense duplex; fixed `SnakeLayoutCellWidth = 60`), then builds `snakeLayoutMatrix` and `CanvasMatrix` afterward. All mutations must go through undoable `Command` / `BaseOperation` (**Invariants A2, B1**).
- **Renderer (`packages/ketcher-core/src/application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer.ts`):** `appendSideConnectionBond()` mixes stale `CanvasMatrix` directions with live `scaledPosition` coordinates, mutates `this.sideConnectionBondTurnPoint`, and hardcodes `dy = 1` bends in `SideChainConnectionBondRendererUtility.ts`. During monomer drag, `DrawingEntityMoveOperation.executeAfterAllOperations()` redraws connected bonds via `remove() + show()` against the stale `canvasMatrix`; during rotation, `movePolymerBond()` calls `moveStart()` / `moveEnd()` which currently asserts `this.hoverLineAreaElement` and crashes on `<path>` side-connection bonds.
- **Attachment-point orientation:** `AttachmentPoint.ts:294-296` overrides `R1 → left` and `R2 → right` (except bases) and calls `SnakeModePolymerBondRenderer.getSideConnectionEndpointAngle(monomer)` for `R3+` and bases.
- **Preserved contracts:** DOM attributes (`data-testid="bond"`, `data-bondtype`, `data-bondid`, `data-frommonomerid`, `data-tomonomerid`, `data-fromattachmentpoint` / `data-toattachmentpoint` omitted for hydrogen bonds), `polymer-bond-body` CSS class + D3 `__data__` binding, `isSnake` duck-typing (`BaseMonomerRenderer`), `instanceof SnakeModePolymerBondRenderer` (`Editor.ts`), and straight dashed hydrogen bonds in Flex mode (`PolymerBondRendererFactory` always instantiates `SnakeModePolymerBondRenderer` for `HydrogenBond`).

## Goals / Non-Goals

**Goals:**
- Separate **symbolic grid routing & corridor lane allocation** (pure domain) from **pixel waypoint resolution & SVG corner rounding** (pure render).
- Make backwards rounded corners geometrically impossible at rest and during any monomer drag/rotation.
- Unify all five route kinds (`same-row`, `straight-vertical`, `between-rows`, `outer-left`, `outer-right`) and all corridors onto one interval-graph lane allocator (`3px` uniform pitch) and one polyline-to-SVG-path builder (`r = 5` quadratic corners with auto-clamping).
- Support on-demand per-row gap expansion in `applySnakeLayout` (PR 3) and eliminate hardcoded RNA duplex wrap lengths (`20` / `210`).
- Keep changes reviewable across 3 staged PRs under `packages/ketcher-core` (+ intentional E2E snapshot updates in `ketcher-autotests`).

**Non-Goals:**
- Rewriting regular non-overlapped Snake backbone routing (`appendSnakeBond` / `updateSnakeBondPath` cubic `c` corners) beyond replacing the hardcoded RNA duplex vertical line lengths in PR 3.
- Dynamic column-width expansion (columns stay fixed at `SnakeLayoutCellWidth = 60`; vertical lanes clamp defensively).
- Re-evaluating route topology or shifting untouched neighboring outer bonds mid-drag (`canvasMatrix` remains static during drag; only the dragged monomer's own connected bonds adapt their endpoints/outerX).
- Implementing `#5070`'s out-of-spec expansions (`R2–R3` / `HydrogenBond` outer-right routing, arbitrary `AP===AP` outer-left routing, same-chain left detour, paired single-nucleotide horizontal shift).

## Decisions

### 1. Two-layer pipeline across the Domain / Render boundary (Invariant A4)
- **Decision:** Keep all topology classification, grid-corridor extraction, interval-graph lane allocation, and per-gap lane counts in pure domain modules under `packages/ketcher-core/src/domain/entities/canvas-matrix/`. Keep pixel waypoint calculation, defensive clamping, `pointsToRoundedSvgPath`, and `getSideConnectionEndpointAngle` in pure render modules under `packages/ketcher-core/src/application/render/renderers/PolymerBondRenderer/`.
- **Alternatives considered:**
  - *Move all routing & lane allocation to `application/render`:* rejected because PR 3's `applySnakeLayout` (in `domain/`) needs per-row-gap lane counts before placing monomers without violating Invariant A4.
  - *Keep legacy `CanvasMatrix` `xOffset`/`yOffset` through PR 1–PR 2 and replace in PR 3:* rejected because it requires throwaway adapter logic in PR 1 and delays fixing `#5081`'s inconsistent neighbor-row corridor baselines.

### 2. Domain `SideChainRoutePlan` contract
Each routed bond in `CanvasMatrix` receives an immutable `SideChainRoutePlan` (stored in `polymerBondToRoutePlan: Map<PolymerBond, SideChainRoutePlan>`, alongside `monomerToChain` from `ChainsCollection`):

```ts
export type SideChainRouteKind =
  | 'same-row'
  | 'straight-vertical'
  | 'between-rows'
  | 'outer-left'
  | 'outer-right';

export interface CorridorLane {
  readonly corridorKey: string; // e.g. "above:r", "gap-h:r", "gap-v:c", "outer-left", "outer-right"
  readonly laneIndex: number;   // 0-based, innermost = 0
  readonly totalLanes: number;  // max lanes in the overlapping cluster (for baseline/clamping)
}

export interface SideChainRoutePlan {
  readonly kind: SideChainRouteKind;
  readonly startMonomer: BaseMonomer; // canonical upper/left monomer (never swapped on LinkerSequenceNode)
  readonly endMonomer: BaseMonomer;
  readonly startCell: { readonly x: number; readonly y: number };
  readonly endCell: { readonly x: number; readonly y: number };
  // Interior corridors (present according to kind):
  readonly topHorizontalLane?: CorridorLane;    // same-row (above) or upper inter-row gap (y = startCell.y)
  readonly verticalCorridorCol?: number;        // column boundary index for vertical leg
  readonly verticalLaneDirection?: -1 | 1;      // -1 = left of column, 1 = right of column
  readonly verticalLane?: CorridorLane;         // inter-column vertical corridor
  readonly bottomHorizontalLane?: CorridorLane; // lower inter-row gap (y = endCell.y - 1) for multi-row
  // Outer corridors (PR 2):
  readonly outerBoundCol?: number;              // min col (outer-left) or max col (outer-right) across [startRow..endRow]
  readonly outerLane?: CorridorLane;
}
```

- **Route precedence** (deterministic per bond between canonical `startCell` and `endCell`, ordered top-to-bottom then left-to-right):
  1. `startCell.y === endCell.y` → **`same-row`** (Rule 1).
  2. `outer-left` (**PR 2**, Rule 3): distinct chains (`startChain !== endChain`), `startCell.y !== endCell.y`, both attachment points are `R1`, `startChain.firstNode?.monomers.includes(startMonomer)` and `endChain.firstNode?.monomers.includes(endMonomer)` (naturally includes single-monomer chains where `firstNode === lastNode`). `outerBoundCol` = minimum occupied column across all rows in `[minRow, maxRow]`.
  3. `outer-right` (**PR 2**, Rule 4): distinct chains (`startChain !== endChain`), `startCell.y !== endCell.y`, both attachment points are `R2`, `startChain.lastNode?.monomers.includes(startMonomer)` and `endChain.lastNode?.monomers.includes(endMonomer)`. `outerBoundCol` = maximum occupied column across all rows in `[minRow, maxRow]`.
  4. `startCell.x === endCell.x` and no occupied cell `(startCell.x, r)` for `startCell.y < r < endCell.y` → **`straight-vertical`**.
  5. Otherwise → **`between-rows`**:
     - Neighbor rows (`endCell.y === startCell.y + 1`, `startCell.x !== endCell.x`): single horizontal corridor `gap-h:${startCell.y}`, no vertical corridor.
     - Multi-row (`endCell.y > startCell.y + 1`): upper horizontal corridor `gap-h:${startCell.y}`, vertical corridor at the shortest unobstructed column boundary (for same-column blocked vertical, left of `startCell.x` with `verticalLaneDirection = -1`; for diagonal multi-row, column edge closest to `endCell.x` toward `startCell.x`), and lower horizontal corridor `gap-h:${endCell.y - 1}`.
- **Endpoint-swap fix:** Canonical `startMonomer` / `endMonomer` come directly from `Cell.monomer` (`firstCell.monomer === polymerBond.firstMonomer`), never `firstCell.node?.monomers.includes(...)`.

### 3. Unified interval-graph corridor lane allocator
- **Decision:** Replace `fillConnectionsOffset` and `fillRightConnectionsOffset` with one pure function `assignCorridorLanes(intervals: CorridorInterval[]): Map<string, CorridorLane>`:
  - Group intervals by `corridorKey`.
  - Within each corridor, sort intervals by **span length ascending** (`(end - start)`), then `start` ascending, then deterministic tie-breaker (`bondId`).
  - Sweep / greedy color: assign the lowest non-negative `laneIndex` not used by any already-assigned overlapping interval (`a.start <= b.end && b.start <= a.end`, inclusive so endpoints sharing a column/row never collide).
  - Compute connected overlap clusters so every bond in an overlapping cluster knows its cluster's `totalLanes` (fixes `#5081` inconsistent neighbor-row baselines and enables defensive clamping).
  - Also expose `CanvasMatrix.getMaxLanesForRowGap(rowIndex: number): number` for PR 3.
- **Alternatives considered:**
  - *Sort by `start` ascending (like `#5070`):* produces avoidable crossings for nested spans; shortest-span-innermost (as in `#5069`) keeps nested arcs concentric.

### 4. Pure polyline waypoint builder + `pointsToRoundedSvgPath`
- **Decision:** Compute orthogonal waypoints `Vec2[]` from `SideChainRoutePlan` + live monomer positions (`scaledPosition`), then convert to SVG `d` with one pure utility `pointsToRoundedSvgPath(points, cornerRadius = 5)`:
  1. **Normalize polyline:** drop consecutive coincident points and collapse collinear intermediate points (preserving orthogonal corners; if a segment reverses 180°, e.g., when a monomer drags across a fixed corridor, preserve the turn cleanly without zero-length NaNs).
  2. **Emit corners:** at every interior vertex `P[i]`, compute unit vectors `uIn = normalize(P[i] - P[i-1])` and `uOut = normalize(P[i+1] - P[i])`, clamp radius `r = Math.min(cornerRadius, lenIn / 2, lenOut / 2)`, draw `L (P[i] - uIn * r)` then `Q P[i] (P[i] + uOut * r)` (quadratic Bezier in absolute coordinates, mathematically identical to `q` at `r = 5` and never needing sign flags).
- **Live-endpoint drag waypoint formulas:**
  - `same-row`: 4 points `(start.x, start.y) → (start.x, archY) → (end.x, archY) → (end.x, end.y)` where `archY = Math.min(start.y, end.y) - BOND_END_LENGTH - laneIndex * LANE_SPACING`. Dragging either monomer above the other lifts `archY` cleanly.
  - `straight-vertical`: 2 points `(start.x, start.y) → (end.x, end.y)` (or if dragged horizontally off-column, falls back to 4-point neighbor-row Z-route using midpoint Y so corners stay orthogonal).
  - `between-rows` (neighbor rows): 4 points `(start.x, start.y) → (start.x, corridorY) → (end.x, corridorY) → (end.x, end.y)`. At rest (`end.y > start.y`), `corridorY` sits inside the inter-row gap `[startBottom + margin, endTop - margin]` at lane offset `laneIndex * effectivePitch` (where `effectivePitch = Math.min(3, availableGap / Math.max(1, totalLanes - 1))`, clamped inside `[gapMinY, gapMaxY]`). When dragged so `end.y <= start.y` (`#4996`), `corridorY` mirrors cleanly between `end.y` and `start.y` (or midpoint), so the bond leaves `start` upward, crosses horizontally, and enters `end` upward—zero self-overlap, zero backwards bends.
  - `between-rows` (multi-row): 6 points `(start.x, start.y) → (start.x, topGapY) → (vertX, topGapY) → (vertX, botGapY) → (end.x, botGapY) → (end.x, end.y)`. Vertical lane X is clamped within the fixed `SnakeLayoutCellWidth = 60` inter-column gap (`[colCenter + halfMonomer + margin, nextColCenter - halfMonomer - margin]`). Even if `end` is dragged above `start` (`botGapY < topGapY`) or sideways past `vertX`, `pointsToRoundedSvgPath` derives every corner from the actual vector transitions.
  - `outer-left` / `outer-right` (PR 2): 4 points `(start.x, start.y) → (outerX, start.y) → (outerX, end.y) → (end.x, end.y)`. Static baseline `baselineX` comes from the rendered monomer X of `outerBoundCol` (`± (SnakeLayoutCellWidth / 2 + BOND_END_LENGTH)`). During drag, `outerX` for `outer-left` uses `Math.min(baselineX, start.x - edgeClearance, end.x - edgeClearance) - laneIndex * 3` (symmetric `Math.max` + `+ laneIndex * 3` for `outer-right`), adapting only the dragged monomer's own bonds.
- **Endpoint angle derivation (`getSideConnectionEndpointAngle`):**
  - Compute directly from the routed polyline's leaving vector at `monomer`: `v = (monomer === startMonomer) ? (P[1] - P[0]) : (P[n-2] - P[n-1])`, returning `Math.atan2(v.y, v.x)` normalized to the `AttachmentPoint` convention (`0` right, `π` left, `-π/2` up, `π/2` down — verified against `AttachmentPoint.test.ts` sign convention!).
- **Safe `moveStart()` / `moveEnd()` and rotation:**
  - In `SnakeModePolymerBondRenderer.moveStart()` / `moveEnd()`, branch on `this.isSideConnectionBondDrawn` (before `moveGraphBondStart`/`End`) to recompute `this.path` via the unified router and update `bodyElement`, `hoverAreaElement`, and `selectionElement` `d` attributes in place (or redraw). Also align `rotateSelectedDrawingEntities` (`DrawingEntitiesManager.ts:824`) with `createDrawingEntityMovingCommand` so undo/redo restores bond paths cleanly.

### 5. PR 3 — On-demand dynamic row-height reservation & dynamic RNA wraps
- **Two-pass row-gap expansion inside `applySnakeLayout`:**
  1. Compute initial symbolic grid positions (`SnakeLayoutModel` rows + default Y coordinates `60` / `142` / `292`) without yet emitting the final `Command` operations (or compute symbolic `initialMatrix` first).
  2. Build the domain route plan & interval-graph lane assignment on that symbolic grid to obtain `maxLanes = getMaxLanesForRowGap(rowIndex)` for each row gap `r → r + 1`.
  3. For each row gap `r`, compute `requiredCorridorHeight = (maxLanes - 1) * 3 + 2 * CORNER_RADIUS + 2 * MONOMER_MARGIN` against `defaultAvailableGap(r)` (derived from domain row step minus `MAX_MONOMER_HEIGHT = 42`). If `requiredCorridorHeight > defaultAvailableGap(r)`, set `extraGapY[r] = requiredCorridorHeight - defaultAvailableGap(r)`; otherwise `0`.
  4. Apply cumulative `extraGapY` offsets to the final monomer Y coordinates before emitting the single atomic undoable `Command` (preserving Invariants A2 and B1) and building the final `CanvasMatrix`.
- **Dynamic RNA duplex wrap lengths (ditching hardcoded `20` and `210`):**
  - Store/derive actual duplex bottom clearance (e.g., `antisenseRowY` relative to `startPosition.y`, or `duplexHeight` passed on `PolymerBond` alongside `hasAntisenseInRow`).
  - `antisenseWrapDrop = Math.min(distanceY - CORNER_LENGTH * 4 - MIN_LEG, SnakeLayoutCellWidth / 2 - 10)` (equals `20` on default rows, stays clear below antisense sugar).
  - `senseWrapDrop = Math.min(distanceY - CORNER_LENGTH * 4 - MIN_LEG, (antisenseRowOffsetY) + antisenseWrapDrop + WRAP_SEPARATION)` where `WRAP_SEPARATION = 10` (equals `180 + 20 + 10 = 210` on default duplexes, and automatically adapts when either intra-duplex or inter-duplex gaps expand).

## Risks / Trade-offs

- **[Broad Playwright snapshot churn]** Optimizing for cleanest unified geometry will change baselines across Snake-mode specs (fixing the 350 existing backwards corners, swapped linker endpoints, and cases `3.1`–`4.7`). → *Mitigation:* Run a deterministic SVG-path geometry audit across the full KET test corpus (verifying 0 backwards corners, tracking monomer-box crossings and overlap counts) before regenerating any Playwright PNG snapshots, and review visual diffs per PR stage.
- **[`AttachmentPoint` angle sign convention mismatch]** `SnakeModePolymerBondRenderer.getSideConnectionEndpointAngle` currently returns `-Math.PI / 2` or `Math.PI / 2` with specific canvas-Y sign semantics tested in `AttachmentPoint.test.ts`. → *Mitigation:* Verify exact sign mapping against `AttachmentPoint.ts` and `AttachmentPoint.test.ts` before replacing the implementation, and add unit tests for all 4 leaving directions (`up`, `down`, `left`, `right`).
- **[Layout double-work performance in PR 3]** Running symbolic route classification before final Y placement adds one extra lightweight grid pass inside `applySnakeLayout`. → *Mitigation:* Symbolic route + interval-graph allocation is `O(E log E)` on bond count with zero DOM reads; only emit final `Command` operations once, and skip any Y shifting when all `extraGapY[r] === 0`.
- **[Domain constant vs actual rendered monomer height in PR 3]** Domain cannot read DOM `monomerSize` (Invariant A4). → *Mitigation:* Size PR 3's row-gap reservation conservatively using `MAX_MONOMER_HEIGHT = 42` (the largest monomer shape in `ketcher-macromolecules`), while PR 1's renderer clamping uses actual `monomerSize` as a safety net.
- **[Legacy white-box unit test breakage]** `PolymerBondRenderer.test.ts:31-57` asserts exact regexes on `SideChainConnectionBondRendererUtility.calculatePathPartAndTurnPoint`. → *Mitigation:* Replace with comprehensive unit tests targeting the new pure domain lane allocator, route classifier, polyline builder, and `pointsToRoundedSvgPath`.

## Migration Plan

Land cleanly in three sequential PRs against `master` (pausing open PRs `#12659`, `#12686`, `#11496`, `#12539` with coordination comments first):
1. **PR 1 (Foundation + `#4996`):** Domain route plan & interval-graph lane allocator + render polyline builder, `pointsToRoundedSvgPath`, defensive clamping, endpoint-swap fix, derived `getSideConnectionEndpointAngle`, safe `moveStart`/`moveEnd`, unit tests, KET geometry audit, app verification (`verify-ketcher`), and PR 1 Playwright snapshot updates.
2. **PR 2 (`#5069` + `#5070`):** Add `outer-left` (R1–R1) and `outer-right` (R2–R2) route kinds + unequal-chain clearance + outer drag adaptation + unit tests + re-enable `side-chain-connections.spec.ts` cases `3.1`–`3.7` & `4.1`–`4.7` + app verification.
3. **PR 3 (`#5081` + dynamic RNA wraps):** On-demand per-row gap expansion in `applySnakeLayout` + dynamic sense/antisense backbone wrap calculation + unit tests + undo/redo & app verification + final snapshot updates.
