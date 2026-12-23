import { clamp } from 'lodash';
import { SnakeLayoutCellWidth } from 'domain/constants';
import { Vec2 } from 'domain/entities/vec2';
import type { SideChainRoutePlan } from 'domain/entities/canvas-matrix/sideChainRoutePlanner';

export const BOND_END_LENGTH = 15;
export const LANE_SPACING = 3;
export const CORNER_RADIUS = 5;
export const MONOMER_CLEARANCE_MARGIN = 4;

export interface MonomerSize {
  readonly width: number;
  readonly height: number;
}

export interface BuildSideChainBondWaypointsParams {
  readonly plan: SideChainRoutePlan;
  readonly startPosition: Vec2;
  readonly endPosition: Vec2;
  readonly startMonomerSize: MonomerSize;
  readonly endMonomerSize: MonomerSize;
  /**
   * Live/static X of the vertical corridor column center. Falls back to
   * `startPosition.x +
   * (verticalCorridorColumn - plan.startCell.x) * SnakeLayoutCellWidth`.
   */
  readonly verticalCorridorColumnCenterX?: number;
  readonly topGapNextRowY?: number;
  readonly topGapNextRowHeight?: number;
  readonly bottomGapPreviousRowY?: number;
  readonly bottomGapPreviousRowHeight?: number;
}

/**
 * Effective lane pitch compressed so `totalLanes` lanes fit inside
 * `available` pixels; falls back to the uniform spacing when room allows.
 */
function effectivePitch(totalLanes: number, available: number): number {
  if (totalLanes <= 1 || available <= 0) {
    return 0;
  }
  return Math.min(LANE_SPACING, available / (totalLanes - 1));
}

/**
 * The single monotonic lane placement used for every shared corridor:
 * lane 0 at `min`, lanes advancing by the (possibly compressed) pitch,
 * never outside `[min, max]`. An inverted gap collapses to its midpoint.
 */
function placeLaneInGap(
  min: number,
  max: number,
  laneIndex: number,
  totalLanes: number,
): number {
  if (max < min) {
    return (min + max) / 2;
  }
  const pitch = effectivePitch(totalLanes, max - min);
  return clamp(min + laneIndex * pitch, min, max);
}

/**
 * Builds orthogonal waypoints for a side-chain bond from its domain route
 * plan and the live monomer positions. Dragged (inverted) geometries mirror
 * cleanly instead of reversing, so consecutive segments never bend backwards.
 */
export function buildSideChainBondWaypoints(
  params: BuildSideChainBondWaypointsParams,
): Vec2[] {
  const { plan } = params;
  const start = new Vec2(params.startPosition.x, params.startPosition.y);
  const end = new Vec2(params.endPosition.x, params.endPosition.y);

  switch (plan.kind) {
    case 'same-row': {
      const lift = Math.max(
        BOND_END_LENGTH,
        Math.max(params.startMonomerSize.height, params.endMonomerSize.height) /
          2 +
          MONOMER_CLEARANCE_MARGIN,
      );
      const archY =
        Math.min(start.y, end.y) -
        lift -
        (plan.topHorizontalLane?.laneIndex ?? 0) * LANE_SPACING;
      return [start, new Vec2(start.x, archY), new Vec2(end.x, archY), end];
    }

    case 'straight-vertical': {
      if (Math.abs(start.x - end.x) < 1e-3) {
        return [start, end];
      }
      const midpointY = (start.y + end.y) / 2;
      return [
        start,
        new Vec2(start.x, midpointY),
        new Vec2(end.x, midpointY),
        end,
      ];
    }

    case 'between-rows': {
      if (!plan.verticalLane) {
        return buildNeighborRowWaypoints(params, start, end);
      }
      return buildMultiRowWaypoints(params, start, end);
    }

    default:
      // Outer kinds arrive in Stage 2; keep a safe direct route meanwhile.
      return [start, end];
  }
}

function buildNeighborRowWaypoints(
  params: BuildSideChainBondWaypointsParams,
  start: Vec2,
  end: Vec2,
): Vec2[] {
  const { plan } = params;
  const laneIndex = plan.topHorizontalLane?.laneIndex ?? 0;
  const totalLanes = plan.topHorizontalLane?.totalLanes ?? 1;

  let corridorY: number;
  if (end.y > start.y) {
    const minY =
      start.y + params.startMonomerSize.height / 2 + MONOMER_CLEARANCE_MARGIN;
    const maxY =
      end.y - params.endMonomerSize.height / 2 - MONOMER_CLEARANCE_MARGIN;
    corridorY = placeLaneInGap(minY, maxY, laneIndex, totalLanes);
  } else {
    // Drag inversion (#4996): mirror between the end (now upper) and start.
    const minY =
      end.y + params.endMonomerSize.height / 2 + MONOMER_CLEARANCE_MARGIN;
    const maxY =
      start.y - params.startMonomerSize.height / 2 - MONOMER_CLEARANCE_MARGIN;
    corridorY = placeLaneInGap(minY, maxY, laneIndex, totalLanes);
  }

  return [start, new Vec2(start.x, corridorY), new Vec2(end.x, corridorY), end];
}

function buildMultiRowWaypoints(
  params: BuildSideChainBondWaypointsParams,
  start: Vec2,
  end: Vec2,
): Vec2[] {
  const { plan } = params;
  const halfPitch = SnakeLayoutCellWidth / 2;

  // Top gap (gap-h:startCell.y): below the start monomer down to the
  // next row's top edge (real row gap when the renderer supplies it).
  const topMinY =
    start.y + params.startMonomerSize.height / 2 + MONOMER_CLEARANCE_MARGIN;
  const nextRowY = params.topGapNextRowY ?? start.y + SnakeLayoutCellWidth;
  const nextRowHalfHeight =
    (params.topGapNextRowHeight ?? params.startMonomerSize.height) / 2;
  const topMaxY = nextRowY - nextRowHalfHeight - MONOMER_CLEARANCE_MARGIN;
  const topLaneIndex = plan.topHorizontalLane?.laneIndex ?? 0;
  const topTotalLanes = plan.topHorizontalLane?.totalLanes ?? 1;
  const topGapY = placeLaneInGap(topMinY, topMaxY, topLaneIndex, topTotalLanes);

  // Bottom gap (gap-h:endCell.y - 1): above the end monomer up to the
  // previous row's bottom edge.
  const previousRowY =
    params.bottomGapPreviousRowY ?? end.y - SnakeLayoutCellWidth;
  const previousRowHalfHeight =
    (params.bottomGapPreviousRowHeight ?? params.endMonomerSize.height) / 2;
  const bottomMinY =
    previousRowY + previousRowHalfHeight + MONOMER_CLEARANCE_MARGIN;
  const bottomMaxY =
    end.y - params.endMonomerSize.height / 2 - MONOMER_CLEARANCE_MARGIN;
  const bottomLaneIndex = plan.bottomHorizontalLane?.laneIndex ?? 0;
  const bottomTotalLanes = plan.bottomHorizontalLane?.totalLanes ?? 1;
  const bottomGapY = placeLaneInGap(
    bottomMinY,
    bottomMaxY,
    bottomLaneIndex,
    bottomTotalLanes,
  );

  // Vertical leg: in the inter-column gap beside the corridor column.
  const verticalLaneDirection = plan.verticalLaneDirection ?? 1;
  const verticalCorridorColumnCenterX =
    params.verticalCorridorColumnCenterX ??
    start.x +
      ((plan.verticalCorridorColumn ?? plan.startCell.x) - plan.startCell.x) *
        SnakeLayoutCellWidth;
  const gapCenterX =
    verticalCorridorColumnCenterX + verticalLaneDirection * halfPitch;
  const maxMonomerHalfWidth =
    Math.max(params.startMonomerSize.width, params.endMonomerSize.width) / 2 +
    MONOMER_CLEARANCE_MARGIN;
  const gapHalfExtent = Math.max(0, halfPitch - maxMonomerHalfWidth);
  const verticalLane = plan.verticalLane;
  const verticalCorridorX = placeLaneInGap(
    gapCenterX - gapHalfExtent,
    gapCenterX + gapHalfExtent,
    verticalLane?.laneIndex ?? 0,
    verticalLane?.totalLanes ?? 1,
  );

  return [
    start,
    new Vec2(start.x, topGapY),
    new Vec2(verticalCorridorX, topGapY),
    new Vec2(verticalCorridorX, bottomGapY),
    new Vec2(end.x, bottomGapY),
    end,
  ];
}

/**
 * Derives the attachment-point angle from a polyline's leaving vector at
 * either endpoint: `atan2(-v.y, -v.x)` (left 0, right PI, down -PI/2, up PI/2).
 */
export function getPolylineEndpointAngle(
  points: readonly Vec2[],
  atStart: boolean,
): number {
  if (points.length < 2) {
    return Math.PI / 2;
  }

  // atan2(-0, -x) is -PI; normalize the rightward direction to +PI.
  const toAngle = (leavingVector: Vec2): number => {
    const angle = Math.atan2(-leavingVector.y, -leavingVector.x);
    return angle === -Math.PI ? Math.PI : angle;
  };

  if (atStart) {
    const endpointPosition = points[0];
    for (let index = 1; index < points.length; index++) {
      const leavingVector = Vec2.diff(points[index], endpointPosition);
      if (leavingVector.length() > 0) {
        return toAngle(leavingVector);
      }
    }
  } else {
    const endpointPosition = points[points.length - 1];
    for (let index = points.length - 2; index >= 0; index--) {
      const leavingVector = Vec2.diff(points[index], endpointPosition);
      if (leavingVector.length() > 0) {
        return toAngle(leavingVector);
      }
    }
  }

  return Math.PI / 2;
}
