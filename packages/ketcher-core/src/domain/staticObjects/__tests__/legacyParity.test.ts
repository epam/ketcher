import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import { imageReferencePositionsFromBox } from 'domain/entities/image';
import { toFixed } from 'utilities';
import { distanceToBox, getHandles, hitTest, resizeShape } from '../geometry';
import type { Handle, ShapeGeometry } from '../types';

// Oracles below reproduce the pre-refactoring implementations from master
// (ReSimpleObject.calcDistance, SimpleObjectResize with an anchor,
// ReImage.getSelectionReferencePositions and calculateDistanceToPoint) so the
// shared core can be compared against them on many generated inputs.

function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const random = createRandom(12645);
const coordinate = () => Math.round((random() * 20 - 10) * 1000) / 1000;
const point = () => new Vec2(coordinate(), coordinate());
const MODES = [
  SimpleObjectMode.ellipse,
  SimpleObjectMode.rectangle,
  SimpleObjectMode.line,
];
const CASES = 400;

function legacyReferencePoints(mode: SimpleObjectMode, pos: Vec2[]): Vec2[] {
  if (mode === SimpleObjectMode.line) {
    return pos.map((item) => new Vec2(item.x, item.y, 0));
  }
  const p0 = new Vec2(
    Math.min(pos[0].x, pos[1].x),
    Math.min(pos[0].y, pos[1].y),
  );
  const w = Math.abs(Vec2.diff(pos[0], pos[1]).x);
  const h = Math.abs(Vec2.diff(pos[0], pos[1]).y);
  return [
    new Vec2(p0.x + 0.5 * w, p0.y),
    new Vec2(p0.x + w, p0.y + 0.5 * h),
    new Vec2(p0.x + 0.5 * w, p0.y + h),
    new Vec2(p0.x, p0.y + 0.5 * h),
    p0,
    new Vec2(p0.x, p0.y + h),
    new Vec2(p0.x + w, p0.y + h),
    new Vec2(p0.x + w, p0.y),
  ];
}

function legacyCalcDistance(
  mode: SimpleObjectMode,
  pos: Vec2[],
  point: Vec2,
  scale: number,
) {
  const refs = legacyReferencePoints(mode, pos)
    .map((rp) => ({ minDist: Math.abs(Vec2.dist(point, rp)), refPoint: rp }))
    .reduce<{ minDist: number; refPoint: Vec2 | null }>(
      (acc, current) => (acc.minDist < current.minDist ? acc : current),
      { minDist: Infinity, refPoint: null },
    );
  let dist: number;
  if (mode === SimpleObjectMode.ellipse) {
    const rad = Vec2.diff(pos[1], pos[0]);
    const rx = rad.x / 2;
    const ry = rad.y / 2;
    const center = Vec2.sum(pos[0], new Vec2(rx, ry));
    const toCenter = Vec2.diff(point, center);
    dist =
      rx === 0 || ry === 0
        ? point.calculateDistanceToLine([pos[0], pos[1]])
        : Math.abs(
            1 -
              (toCenter.x * toCenter.x) / (rx * rx) -
              (toCenter.y * toCenter.y) / (ry * ry),
          );
  } else if (mode === SimpleObjectMode.rectangle) {
    const topX = Math.min(pos[0].x, pos[1].x);
    const topY = Math.min(pos[0].y, pos[1].y);
    const bottomX = Math.max(pos[0].x, pos[1].x);
    const bottomY = Math.max(pos[0].y, pos[1].y);
    const distances: number[] = [];
    if (point.x >= topX && point.x <= bottomX) {
      if (point.y < topY) distances.push(topY - point.y);
      else if (point.y > bottomY) distances.push(point.y - bottomY);
      else distances.push(point.y - topY, bottomY - point.y);
    }
    if (point.x < topX && point.y < topY)
      distances.push(Vec2.dist(new Vec2(topX, topY), point));
    if (point.x > bottomX && point.y > bottomY)
      distances.push(Vec2.dist(new Vec2(bottomX, bottomY), point));
    if (point.x < topX && point.y > bottomY)
      distances.push(Vec2.dist(new Vec2(topX, bottomY), point));
    if (point.x > bottomX && point.y < topY)
      distances.push(Vec2.dist(new Vec2(bottomX, topY), point));
    if (point.y >= topY && point.y <= bottomY) {
      if (point.x < topX) distances.push(topX - point.x);
      else if (point.x > bottomX) distances.push(point.x - bottomX);
      else distances.push(point.x - topX, bottomX - point.x);
    }
    dist = Math.min(...distances);
  } else {
    dist = point.calculateDistanceToLine([pos[0], pos[1]]);
  }
  return {
    minDist: Math.min(refs.minDist, dist),
    refPoint: refs.minDist <= 8 / scale ? refs.refPoint : null,
  };
}

function legacyResize(
  mode: SimpleObjectMode,
  pos: Vec2[],
  anchorPoint: Vec2,
  pointer: Vec2,
): Vec2[] {
  const item = { pos: pos.map((p) => new Vec2(p)) };
  const anchor = new Vec2(anchorPoint);
  const current = new Vec2(pointer);

  if (mode === SimpleObjectMode.line) {
    const previous0 = item.pos[0].get_xy0();
    const previous1 = item.pos[1].get_xy0();
    if (
      toFixed(anchor.x) === toFixed(item.pos[1].x) &&
      toFixed(anchor.y) === toFixed(item.pos[1].y)
    ) {
      item.pos[1].x = anchor.x = current.x;
      current.x = previous1.x;
      item.pos[1].y = anchor.y = current.y;
      current.y = previous1.y;
    }
    if (
      toFixed(anchor.x) === toFixed(item.pos[0].x) &&
      toFixed(anchor.y) === toFixed(item.pos[0].y)
    ) {
      item.pos[0].x = anchor.x = current.x;
      current.x = previous0.x;
      item.pos[0].y = anchor.y = current.y;
      current.y = previous0.y;
    }
    return item.pos;
  }

  const previous0 = item.pos[0].get_xy0();
  const previous1 = item.pos[1].get_xy0();
  if (toFixed(anchor.x) === toFixed(item.pos[1].x)) {
    item.pos[1].x = anchor.x = current.x;
    current.x = previous1.x;
  }
  if (toFixed(anchor.y) === toFixed(item.pos[1].y)) {
    item.pos[1].y = anchor.y = current.y;
    current.y = previous1.y;
  }
  if (toFixed(anchor.x) === toFixed(item.pos[0].x)) {
    item.pos[0].x = anchor.x = current.x;
    current.x = previous0.x;
  }
  if (toFixed(anchor.y) === toFixed(item.pos[0].y)) {
    item.pos[0].y = anchor.y = current.y;
    current.y = previous0.y;
  }
  return item.pos;
}

// The legacy code built the far corner as `min + |size|`, the shared code uses
// the max coordinate directly, so the two can differ in the last float bits.
function expectSamePoints(
  actual: Array<Vec2 | null | undefined>,
  expected: Array<Vec2 | null | undefined>,
) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => {
    const reference = expected[index];
    if (!value || !reference) {
      expect(value ?? null).toBe(reference ?? null);
      return;
    }
    expect(value.x).toBeCloseTo(reference.x, 9);
    expect(value.y).toBeCloseTo(reference.y, 9);
  });
}

describe('shared geometry matches the pre-refactoring implementation', () => {
  it('hit distance and reference point match ReSimpleObject.calcDistance', () => {
    for (let index = 0; index < CASES; index++) {
      const mode = MODES[index % MODES.length];
      const pos = [point(), point()];
      const probe = point();
      const scale = 40;
      const legacy = legacyCalcDistance(mode, pos, probe, scale);
      const shape: ShapeGeometry = { kind: mode, start: pos[0], end: pos[1] };
      const result = hitTest(shape, probe, {
        outline: Infinity,
        handle: 8 / scale,
      });

      expect(result?.distance).toBeCloseTo(legacy.minDist, 9);
      expectSamePoints([result?.handlePosition], [legacy.refPoint]);
    }
  });

  it('handle positions keep the legacy order and values', () => {
    for (let index = 0; index < CASES; index++) {
      const mode = MODES[index % MODES.length];
      const pos = [point(), point()];
      const handles = getHandles({ kind: mode, start: pos[0], end: pos[1] });

      expectSamePoints([...handles.values()], legacyReferencePoints(mode, pos));
    }
  });

  it('resizing by a named handle matches the legacy anchor-based resize', () => {
    for (let index = 0; index < CASES; index++) {
      const mode = MODES[index % MODES.length];
      const pos = [point(), point()];
      const pointer = point();
      const shape: ShapeGeometry = { kind: mode, start: pos[0], end: pos[1] };

      getHandles(shape).forEach((anchor, handle: Handle) => {
        const legacy = legacyResize(mode, pos, anchor, pointer);
        const result = resizeShape(shape, handle, pointer);

        expectSamePoints([result.start, result.end], legacy);
      });
    }
  });

  it('image selection handles and hit distance match ReImage', () => {
    for (let index = 0; index < CASES; index++) {
      const [a, b] = [point(), point()];
      const min = new Vec2(Math.min(a.x, b.x), Math.min(a.y, b.y));
      const max = new Vec2(Math.max(a.x, b.x), Math.max(a.y, b.y));
      const topRight = new Vec2(max.x, min.y);
      const bottomLeft = new Vec2(min.x, max.y);
      const probe = point();

      expectSamePoints(
        Object.values(imageReferencePositionsFromBox({ min, max })),
        [
          min,
          Vec2.centre(min, topRight),
          topRight,
          Vec2.centre(topRight, max),
          max,
          Vec2.centre(bottomLeft, max),
          bottomLeft,
          Vec2.centre(min, bottomLeft),
        ],
      );

      const legacyDistance = probe.isInsidePolygon([
        min,
        topRight,
        max,
        bottomLeft,
      ])
        ? 0
        : Math.min(
            probe.calculateDistanceToLine([min, topRight]),
            probe.calculateDistanceToLine([topRight, max]),
            probe.calculateDistanceToLine([max, bottomLeft]),
            probe.calculateDistanceToLine([bottomLeft, min]),
          );
      expect(distanceToBox({ min, max }, probe)).toBeCloseTo(legacyDistance, 9);
    }
  });
});
