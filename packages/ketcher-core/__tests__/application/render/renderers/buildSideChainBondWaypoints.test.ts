import {
  buildSideChainBondWaypoints,
  getPolylineEndpointAngle,
} from 'application/render/renderers/PolymerBondRenderer/buildSideChainBondWaypoints';
import type { SideChainRoutePlan } from 'domain/entities/canvas-matrix/sideChainRoutePlanner';
import type { CorridorLane } from 'domain/entities/canvas-matrix/assignCorridorLanes';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { Vec2 } from 'domain/entities/vec2';

const SIZE = { width: 32, height: 32 };

function lane(
  laneIndex: number,
  totalLanes: number,
  corridorKey = 'gap-h:0',
): CorridorLane {
  return { corridorKey, laneIndex, totalLanes };
}

function makePlan(overrides: Partial<SideChainRoutePlan>): SideChainRoutePlan {
  return {
    kind: 'between-rows',
    startMonomer: {} as BaseMonomer,
    endMonomer: {} as BaseMonomer,
    startCell: new Vec2(0, 0),
    endCell: new Vec2(1, 1),
    ...overrides,
  } as SideChainRoutePlan;
}

interface BuildExtra {
  verticalCorridorColumnCenterX?: number;
  topGapNextRowY?: number;
  topGapNextRowHeight?: number;
  bottomGapPreviousRowY?: number;
  bottomGapPreviousRowHeight?: number;
}

function build(
  plan: SideChainRoutePlan,
  startPosition: Vec2,
  endPosition: Vec2,
  extra: BuildExtra = {},
) {
  return buildSideChainBondWaypoints({
    plan,
    startPosition,
    endPosition,
    startMonomerSize: SIZE,
    endMonomerSize: SIZE,
    verticalCorridorColumnCenterX: extra.verticalCorridorColumnCenterX,
    topGapNextRowY: extra.topGapNextRowY,
    topGapNextRowHeight: extra.topGapNextRowHeight,
    bottomGapPreviousRowY: extra.bottomGapPreviousRowY,
    bottomGapPreviousRowHeight: extra.bottomGapPreviousRowHeight,
  });
}

/** Every consecutive segment pair must be straight or a 90-degree turn. */
function expectNoBackwardsBends(points: readonly Vec2[]) {
  for (let index = 1; index < points.length - 1; index++) {
    const incomingVector = Vec2.diff(points[index], points[index - 1]);
    const outgoingVector = Vec2.diff(points[index + 1], points[index]);
    // Orthogonality: each segment is axis-aligned.
    expect(incomingVector.x === 0 || incomingVector.y === 0).toBe(true);
    expect(outgoingVector.x === 0 || outgoingVector.y === 0).toBe(true);
    if (incomingVector.length() > 0 && outgoingVector.length() > 0) {
      expect(Vec2.dot(incomingVector, outgoingVector)).toBeGreaterThanOrEqual(
        0,
      );
    }
  }
}

describe('buildSideChainBondWaypoints', () => {
  describe('same-row', () => {
    it('arches above both monomers at rest', () => {
      const plan = makePlan({
        kind: 'same-row',
        topHorizontalLane: lane(0, 1, 'above:0'),
      });
      const points = build(plan, new Vec2(0, 100), new Vec2(60, 100));

      // archY = 100 - max(15, 16 + 4) = 80
      expect(points).toEqual([
        new Vec2(0, 100),
        new Vec2(0, 80),
        new Vec2(60, 80),
        new Vec2(60, 100),
      ]);
      expectNoBackwardsBends(points);
    });

    it('offsets nested lanes by 3px and follows a vertical drag', () => {
      const plan = makePlan({
        kind: 'same-row',
        topHorizontalLane: lane(2, 3, 'above:0'),
      });
      const points = build(plan, new Vec2(0, 100), new Vec2(60, 40));

      // archY = min(100, 40) - 20 - 2 * 3 = 14
      expect(points[1]).toEqual(new Vec2(0, 14));
      expect(points[2]).toEqual(new Vec2(60, 14));
      expectNoBackwardsBends(points);
    });
  });

  describe('straight-vertical', () => {
    it('returns a direct 2-point route when aligned', () => {
      const plan = makePlan({ kind: 'straight-vertical' });
      const points = build(plan, new Vec2(10, 0), new Vec2(10, 90));

      expect(points).toEqual([new Vec2(10, 0), new Vec2(10, 90)]);
    });

    it('falls back to a Z-route when dragged horizontally off-column', () => {
      const plan = makePlan({ kind: 'straight-vertical' });
      const points = build(plan, new Vec2(10, 0), new Vec2(70, 90));

      expect(points).toEqual([
        new Vec2(10, 0),
        new Vec2(10, 45),
        new Vec2(70, 45),
        new Vec2(70, 90),
      ]);
      expectNoBackwardsBends(points);
    });
  });

  describe('between-rows (neighbor rows)', () => {
    const neighborPlan = (laneIndex: number, totalLanes: number) =>
      makePlan({
        kind: 'between-rows',
        topHorizontalLane: lane(laneIndex, totalLanes),
      });

    it('routes through the row gap at rest', () => {
      const points = build(
        neighborPlan(0, 1),
        new Vec2(0, 0),
        new Vec2(60, 60),
      );

      // gap bounds: [0 + 20, 60 - 20] = [20, 40]; lane 0 sits at minY.
      expect(points).toEqual([
        new Vec2(0, 0),
        new Vec2(0, 20),
        new Vec2(60, 20),
        new Vec2(60, 60),
      ]);
      expectNoBackwardsBends(points);
    });

    it('stacks lanes downward from the start monomer', () => {
      const points = build(
        neighborPlan(1, 2),
        new Vec2(0, 0),
        new Vec2(60, 60),
      );

      expect(points[1]).toEqual(new Vec2(0, 23));
      expectNoBackwardsBends(points);
    });

    it('clamps dense lanes strictly inside a tight gap', () => {
      for (let laneIndex = 0; laneIndex < 20; laneIndex++) {
        const points = build(
          neighborPlan(laneIndex, 20),
          new Vec2(0, 0),
          new Vec2(60, 60),
        );
        expect(points[1].y).toBeGreaterThanOrEqual(20);
        expect(points[1].y).toBeLessThanOrEqual(40);
        expectNoBackwardsBends(points);
      }
    });

    it('uses the midpoint when the gap is compressed during a drag', () => {
      const points = build(
        neighborPlan(0, 1),
        new Vec2(0, 0),
        new Vec2(60, 20),
      );

      // placeLaneInGap midpoint of the inverted bounds [20, 0].
      expect(points[1]).toEqual(new Vec2(0, 10));
      expectNoBackwardsBends(points);
    });

    it('mirrors cleanly when the lower monomer is dragged above the upper (#4996)', () => {
      const points = build(
        neighborPlan(0, 1),
        new Vec2(0, 60),
        new Vec2(60, 0),
      );

      // Mirrored bounds: [0 + 20, 60 - 20] = [20, 40]; lane 0 near the end monomer.
      expect(points).toEqual([
        new Vec2(0, 60),
        new Vec2(0, 20),
        new Vec2(60, 20),
        new Vec2(60, 0),
      ]);
      expectNoBackwardsBends(points);
    });
  });

  describe('between-rows (multi-row)', () => {
    const multiPlan = (overrides: Partial<SideChainRoutePlan> = {}) =>
      makePlan({
        kind: 'between-rows',
        startCell: new Vec2(0, 0),
        endCell: new Vec2(2, 2),
        topHorizontalLane: lane(0, 1, 'gap-h:0'),
        verticalCorridorColumn: 1,
        verticalLaneDirection: 1,
        verticalLane: lane(0, 1, 'gap-v:1'),
        bottomHorizontalLane: lane(0, 1, 'gap-h:1'),
        ...overrides,
      });

    it('routes through the vertical corridor at rest', () => {
      const points = build(multiPlan(), new Vec2(0, 0), new Vec2(120, 120), {
        verticalCorridorColumnCenterX: 60,
      });

      // lane 0 sits at each gap minimum: top 20, vertical gapLeft 80,
      // bottom prev-row bound 120 - 40 = 80.
      expect(points).toEqual([
        new Vec2(0, 0),
        new Vec2(0, 20),
        new Vec2(80, 20),
        new Vec2(80, 80),
        new Vec2(120, 80),
        new Vec2(120, 120),
      ]);
      expectNoBackwardsBends(points);
    });

    it('shifts the vertical leg left for a blocked same-column bond', () => {
      const points = build(
        multiPlan({
          verticalCorridorColumn: 1,
          verticalLaneDirection: -1,
          verticalLane: lane(0, 1, 'gap-v:0'),
        }),
        new Vec2(60, 0),
        new Vec2(60, 120),
        { verticalCorridorColumnCenterX: 60 },
      );

      // gapCenter 30, lane 0 at gapLeft = 30 - (30 - 20) = 20.
      expect(points[2].x).toBe(20);
      expect(points[3].x).toBe(20);
      expectNoBackwardsBends(points);
    });

    it('keeps clean corners when the end is dragged above the start (#4996)', () => {
      const points = build(multiPlan(), new Vec2(0, 120), new Vec2(120, 0), {
        verticalCorridorColumnCenterX: 60,
      });

      expect(points).toHaveLength(6);
      expectNoBackwardsBends(points);
    });

    it('keeps clean corners when dragged sideways past the vertical corridor', () => {
      const points = build(multiPlan(), new Vec2(0, 0), new Vec2(20, 120), {
        verticalCorridorColumnCenterX: 60,
      });

      expect(points).toHaveLength(6);
      expectNoBackwardsBends(points);
    });

    it('clamps dense top lanes inside the default row gap', () => {
      const points = build(
        multiPlan({
          topHorizontalLane: lane(19, 20, 'gap-h:0'),
          verticalLane: lane(0, 1, 'gap-v:1'),
        }),
        new Vec2(0, 0),
        new Vec2(120, 120),
        { verticalCorridorColumnCenterX: 60 },
      );

      // Full default row gap bounds: [20, 60 - 20] = [20, 40].
      expect(points[1].y).toBeGreaterThanOrEqual(20);
      expect(points[1].y).toBeLessThanOrEqual(40);
      expectNoBackwardsBends(points);
    });
  });
});

describe('shared corridor lane placement', () => {
  const multiPlan = (overrides: Partial<SideChainRoutePlan> = {}) =>
    makePlan({
      kind: 'between-rows',
      startCell: new Vec2(0, 0),
      endCell: new Vec2(2, 2),
      topHorizontalLane: lane(0, 1, 'gap-h:0'),
      verticalCorridorColumn: 1,
      verticalLaneDirection: 1,
      verticalLane: lane(0, 1, 'gap-v:0'),
      bottomHorizontalLane: lane(0, 1, 'gap-h:1'),
      ...overrides,
    });

  const neighborPlanFor = (
    laneIndex: number,
    totalLanes: number,
    corridorKey = 'gap-h:0',
  ) =>
    makePlan({
      kind: 'between-rows',
      topHorizontalLane: lane(laneIndex, totalLanes, corridorKey),
    });

  it('keeps neighbor-row and multi-row top lanes sharing gap-h:0 distinct', () => {
    [2, 5, 8, 20].forEach((totalLanes) => {
      const horizontalPositions: number[] = [];
      for (let laneIndex = 0; laneIndex < totalLanes; laneIndex++) {
        const y =
          laneIndex % 2 === 0
            ? build(
                neighborPlanFor(laneIndex, totalLanes),
                new Vec2(0, 0),
                new Vec2(60, 60),
              )[1].y
            : build(
                multiPlan({
                  topHorizontalLane: lane(laneIndex, totalLanes, 'gap-h:0'),
                }),
                new Vec2(0, 0),
                new Vec2(120, 120),
                { verticalCorridorColumnCenterX: 60 },
              )[1].y;
        horizontalPositions.push(y);
      }

      expect(new Set(horizontalPositions).size).toBe(totalLanes);
      horizontalPositions.forEach((y) => {
        expect(y).toBeGreaterThanOrEqual(20);
        expect(y).toBeLessThanOrEqual(40);
      });
      for (let i = 1; i < horizontalPositions.length; i++) {
        expect(horizontalPositions[i]).toBeGreaterThan(
          horizontalPositions[i - 1],
        );
      }
    });
  });

  it('keeps multi-row bottom and neighbor-row lanes sharing gap-h:1 distinct', () => {
    [2, 5, 8, 20].forEach((totalLanes) => {
      const horizontalPositions: number[] = [];
      for (let laneIndex = 0; laneIndex < totalLanes; laneIndex++) {
        const y =
          laneIndex % 2 === 0
            ? build(
                neighborPlanFor(laneIndex, totalLanes, 'gap-h:1'),
                new Vec2(0, 60),
                new Vec2(60, 120),
              )[1].y
            : build(
                multiPlan({
                  bottomHorizontalLane: lane(laneIndex, totalLanes, 'gap-h:1'),
                }),
                new Vec2(0, 0),
                new Vec2(120, 120),
                { verticalCorridorColumnCenterX: 60 },
              )[4].y;
        horizontalPositions.push(y);
      }

      expect(new Set(horizontalPositions).size).toBe(totalLanes);
      horizontalPositions.forEach((y) => {
        expect(y).toBeGreaterThanOrEqual(80);
        expect(y).toBeLessThanOrEqual(100);
      });
      for (let i = 1; i < horizontalPositions.length; i++) {
        expect(horizontalPositions[i]).toBeGreaterThan(
          horizontalPositions[i - 1],
        );
      }
    });
  });

  it('keeps opposite-direction vertical bonds sharing gap-v:0 distinct and monotonic', () => {
    [2, 20].forEach((totalLanes) => {
      const verticalPositions: number[] = [];
      for (let laneIndex = 0; laneIndex < totalLanes; laneIndex++) {
        const verticalLane = lane(laneIndex, totalLanes, 'gap-v:0');
        const x =
          laneIndex % 2 === 0
            ? build(
                multiPlan({
                  verticalLaneDirection: 1,
                  verticalLane,
                }),
                new Vec2(0, 0),
                new Vec2(120, 120),
                { verticalCorridorColumnCenterX: 0 },
              )[2].x
            : build(
                multiPlan({
                  verticalLaneDirection: -1,
                  verticalLane,
                }),
                new Vec2(60, 0),
                new Vec2(60, 120),
                { verticalCorridorColumnCenterX: 60 },
              )[2].x;
        verticalPositions.push(x);
      }

      expect(new Set(verticalPositions).size).toBe(totalLanes);
      expect(verticalPositions[0]).toBe(20);
      verticalPositions.forEach((x) => {
        expect(x).toBeGreaterThanOrEqual(20);
        expect(x).toBeLessThanOrEqual(40);
      });
      for (let i = 1; i < verticalPositions.length; i++) {
        expect(verticalPositions[i]).toBeGreaterThan(verticalPositions[i - 1]);
      }
      if (totalLanes === 20) {
        expect(verticalPositions[verticalPositions.length - 1]).toBe(40);
      }
    });
  });

  it('uses the full RNA row gap instead of compressing at 30px', () => {
    const points = build(
      multiPlan({ topHorizontalLane: lane(5, 20, 'gap-h:0') }),
      new Vec2(0, 0),
      new Vec2(120, 142),
      {
        verticalCorridorColumnCenterX: 60,
        topGapNextRowY: 142,
        topGapNextRowHeight: 32,
      },
    );

    // bounds [20, 142 - 16 - 4]; pitch stays 3px: 20 + 5 * 3 = 35.
    expect(points[1].y).toBe(35);
    expectNoBackwardsBends(points);
  });
});

describe('getPolylineEndpointAngle', () => {
  it.each([
    [
      'leaving left',
      [new Vec2(10, 0), new Vec2(0, 0), new Vec2(0, 10)],
      true,
      0,
    ],
    [
      'leaving right',
      [new Vec2(0, 0), new Vec2(10, 0), new Vec2(10, 10)],
      true,
      Math.PI,
    ],
    [
      'leaving down',
      [new Vec2(0, 0), new Vec2(0, 10), new Vec2(10, 10)],
      true,
      -Math.PI / 2,
    ],
    [
      'leaving up',
      [new Vec2(0, 10), new Vec2(0, 0), new Vec2(10, 0)],
      true,
      Math.PI / 2,
    ],
    [
      'leaving left at the end',
      [new Vec2(0, 0), new Vec2(0, 10), new Vec2(10, 10)],
      false,
      0,
    ],
  ])('%s', (_name, points, atStart, expected) => {
    expect(
      getPolylineEndpointAngle(points as Vec2[], atStart as boolean),
    ).toBeCloseTo(expected as number, 10);
  });

  it('skips coincident leading points', () => {
    const angle = getPolylineEndpointAngle(
      [new Vec2(0, 0), new Vec2(0, 0), new Vec2(0, -10)],
      true,
    );
    expect(angle).toBeCloseTo(Math.PI / 2, 10);
  });

  it('defaults to PI/2 for a degenerate polyline', () => {
    expect(getPolylineEndpointAngle([new Vec2(0, 0)], true)).toBe(Math.PI / 2);
    expect(
      getPolylineEndpointAngle([new Vec2(0, 0), new Vec2(0, 0)], false),
    ).toBe(Math.PI / 2);
  });
});
