import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type { Cell } from 'domain/entities/canvas-matrix/Cell';
import type { Matrix } from 'domain/entities/canvas-matrix/Matrix';
import { Vec2 } from 'domain/entities/vec2';
import {
  assignCorridorLanes,
  type CorridorInterval,
  type CorridorLane,
} from 'domain/entities/canvas-matrix/assignCorridorLanes';

export type SideChainRouteKind =
  | 'same-row'
  | 'straight-vertical'
  | 'between-rows'
  | 'outer-left'
  | 'outer-right';

export interface SideChainRoutePlan {
  readonly kind: SideChainRouteKind;
  readonly startMonomer: BaseMonomer;
  readonly endMonomer: BaseMonomer;
  readonly startCell: Vec2;
  readonly endCell: Vec2;
  readonly topHorizontalLane?: CorridorLane;
  readonly verticalCorridorColumn?: number;
  readonly verticalLaneDirection?: -1 | 1;
  readonly verticalLane?: CorridorLane;
  readonly bottomHorizontalLane?: CorridorLane;
  readonly outerBoundColumn?: number;
  readonly outerLane?: CorridorLane;
}

export interface SideChainRoutePlanningResult {
  readonly polymerBondToRoutePlan: Map<PolymerBond, SideChainRoutePlan>;
  readonly rowGapMaxLanes: Map<number, number>;
}

interface DraftPlan {
  bond: PolymerBond;
  kind: SideChainRouteKind;
  startMonomer: BaseMonomer;
  endMonomer: BaseMonomer;
  startCell: Vec2;
  endCell: Vec2;
  verticalCorridorColumn?: number;
  verticalLaneDirection?: -1 | 1;
  topIntervalId?: string;
  verticalIntervalId?: string;
  bottomIntervalId?: string;
}

/**
 * Builds symbolic (pixel-free) route plans for side-chain-like bonds and
 * resolves their corridor lanes with one interval-graph allocation pass.
 * Canonical endpoints are ordered by their own cells (upper row first, then
 * left column first), never by the monomers listed on a cell's node.
 */
export function planSideChainRoutes(
  matrix: Matrix<Cell>,
  monomerToCell: Map<BaseMonomer, Cell>,
): SideChainRoutePlanningResult {
  const occupiedCells = new Set(
    [...monomerToCell.values()].map((cell) => `${cell.x},${cell.y}`),
  );
  const hasMonomerAt = (x: number, y: number): boolean => {
    // Matrix indices are (row, col) === (y, x).
    const cell = matrix.get(y, x);
    return cell ? Boolean(cell.monomer) : occupiedCells.has(`${x},${y}`);
  };

  const eligibleBonds = new Set<PolymerBond>();
  monomerToCell.forEach((_, monomer) => {
    monomer.forEachBond((bond) => {
      if (bond instanceof MonomerToAtomBond) {
        return;
      }
      if (bond.isSideChainConnection || bond.isOverlappedByMonomer) {
        eligibleBonds.add(bond);
      }
    });
  });

  const intervals: CorridorInterval[] = [];
  const drafts: DraftPlan[] = [];

  eligibleBonds.forEach((bond) => {
    const secondMonomer = bond.secondMonomer;
    if (!secondMonomer) {
      return;
    }
    const firstCell = monomerToCell.get(bond.firstMonomer);
    const secondCell = monomerToCell.get(secondMonomer);
    if (!firstCell || !secondCell) {
      return;
    }

    const firstIsStart =
      firstCell.y < secondCell.y ||
      (firstCell.y === secondCell.y && firstCell.x <= secondCell.x);
    const startMonomer = firstIsStart ? bond.firstMonomer : secondMonomer;
    const endMonomer = firstIsStart ? secondMonomer : bond.firstMonomer;
    const startCell = firstIsStart ? firstCell : secondCell;
    const endCell = firstIsStart ? secondCell : firstCell;

    const draft: DraftPlan = {
      bond,
      kind: 'between-rows',
      startMonomer,
      endMonomer,
      startCell: new Vec2(startCell.x, startCell.y),
      endCell: new Vec2(endCell.x, endCell.y),
    };
    const addInterval = (
      role: string,
      corridorKey: string,
      start: number,
      end: number,
    ): string => {
      const id = `${bond.id}:${role}`;
      intervals.push({ id, corridorKey, start, end });
      return id;
    };

    if (startCell.y === endCell.y) {
      draft.kind = 'same-row';
      draft.topIntervalId = addInterval(
        'top',
        `above:${startCell.y}`,
        startCell.x,
        endCell.x,
      );
    } else if (
      startCell.x === endCell.x &&
      isStraightVerticalColumnClear(
        hasMonomerAt,
        draft.startCell,
        draft.endCell,
      )
    ) {
      draft.kind = 'straight-vertical';
    } else if (endCell.y === startCell.y + 1) {
      draft.kind = 'between-rows';
      draft.topIntervalId = addInterval(
        'top',
        `gap-h:${startCell.y}`,
        startCell.x,
        endCell.x,
      );
    } else if (startCell.x === endCell.x) {
      draft.kind = 'between-rows';
      draft.verticalCorridorColumn = startCell.x;
      draft.verticalLaneDirection = -1;
      draft.topIntervalId = addInterval(
        'top',
        `gap-h:${startCell.y}`,
        startCell.x,
        startCell.x,
      );
      draft.verticalIntervalId = addInterval(
        'vertical',
        verticalGapKey(startCell.x, -1),
        startCell.y,
        endCell.y,
      );
      draft.bottomIntervalId = addInterval(
        'bottom',
        `gap-h:${endCell.y - 1}`,
        endCell.x,
        endCell.x,
      );
    } else {
      draft.kind = 'between-rows';
      const verticalLaneDirection: -1 | 1 = endCell.x > startCell.x ? 1 : -1;
      const verticalCorridorColumn = endCell.x - verticalLaneDirection;
      draft.verticalCorridorColumn = verticalCorridorColumn;
      draft.verticalLaneDirection = verticalLaneDirection;
      draft.topIntervalId = addInterval(
        'top',
        `gap-h:${startCell.y}`,
        startCell.x,
        verticalCorridorColumn,
      );
      draft.verticalIntervalId = addInterval(
        'vertical',
        verticalGapKey(verticalCorridorColumn, verticalLaneDirection),
        startCell.y,
        endCell.y,
      );
      draft.bottomIntervalId = addInterval(
        'bottom',
        `gap-h:${endCell.y - 1}`,
        verticalCorridorColumn,
        endCell.x,
      );
    }

    drafts.push(draft);
  });

  const lanes = assignCorridorLanes(intervals);

  const polymerBondToRoutePlan = new Map<PolymerBond, SideChainRoutePlan>();
  drafts.forEach((draft) => {
    polymerBondToRoutePlan.set(draft.bond, {
      kind: draft.kind,
      startMonomer: draft.startMonomer,
      endMonomer: draft.endMonomer,
      startCell: draft.startCell,
      endCell: draft.endCell,
      topHorizontalLane: draft.topIntervalId
        ? lanes.get(draft.topIntervalId)
        : undefined,
      verticalCorridorColumn: draft.verticalCorridorColumn,
      verticalLaneDirection: draft.verticalLaneDirection,
      verticalLane: draft.verticalIntervalId
        ? lanes.get(draft.verticalIntervalId)
        : undefined,
      bottomHorizontalLane: draft.bottomIntervalId
        ? lanes.get(draft.bottomIntervalId)
        : undefined,
    });
  });

  const rowGapMaxLanes = new Map<number, number>();
  lanes.forEach((lane) => {
    const row = parseGapRow(lane.corridorKey);
    if (row === undefined) {
      return;
    }
    rowGapMaxLanes.set(
      row,
      Math.max(rowGapMaxLanes.get(row) ?? 0, lane.totalLanes),
    );
  });

  return { polymerBondToRoutePlan, rowGapMaxLanes };
}

/**
 * Physical inter-column gap index: gap `g` lies between columns `g` and
 * `g + 1`, so a leftward corridor at column `column` shares gap
 * `column - 1` with a rightward corridor anchored at column `column - 1`.
 */
function verticalGapKey(column: number, verticalLaneDirection: -1 | 1): string {
  return `gap-v:${verticalLaneDirection === -1 ? column - 1 : column}`;
}

function isStraightVerticalColumnClear(
  hasMonomerAt: (x: number, y: number) => boolean,
  startCell: Vec2,
  endCell: Vec2,
): boolean {
  for (let row = startCell.y + 1; row < endCell.y; row++) {
    if (hasMonomerAt(startCell.x, row)) {
      return false;
    }
  }
  return true;
}

function parseGapRow(corridorKey: string): number | undefined {
  const prefix = 'gap-h:';
  if (!corridorKey.startsWith(prefix)) {
    return undefined;
  }
  const row = Number(corridorKey.slice(prefix.length));
  return Number.isFinite(row) ? row : undefined;
}
