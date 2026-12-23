import { Vec2 } from 'domain/entities/vec2';

const EPSILON = 1e-6;

function normalizePoints(points: readonly Vec2[]): Vec2[] {
  const deduplicated: Vec2[] = [];
  points.forEach((point) => {
    const previousAddedPoint = deduplicated[deduplicated.length - 1];
    if (
      !previousAddedPoint ||
      Vec2.dist(point, previousAddedPoint) >= EPSILON
    ) {
      deduplicated.push(new Vec2(point.x, point.y));
    }
  });

  const result: Vec2[] = [];
  deduplicated.forEach((point) => {
    result.push(point);
    while (result.length >= 3) {
      const previousPoint = result[result.length - 3];
      const middlePoint = result[result.length - 2];
      const nextPoint = result[result.length - 1];
      const incomingVector = Vec2.diff(middlePoint, previousPoint);
      const outgoingVector = Vec2.diff(nextPoint, middlePoint);
      const incomingLength = incomingVector.length();
      const outgoingLength = outgoingVector.length();
      if (incomingLength === 0 || outgoingLength === 0) {
        break;
      }
      const dotProduct = Vec2.dot(
        incomingVector.normalized(),
        outgoingVector.normalized(),
      );
      if (dotProduct > 1 - EPSILON) {
        result.splice(result.length - 2, 1);
      } else {
        break;
      }
    }
  });
  return result;
}

/**
 * Converts an orthogonal polyline into an SVG path with quadratic rounded
 * corners. The corner radius is auto-clamped to half of each adjacent
 * segment so short segments never produce overshooting corners.
 */
export function pointsToRoundedSvgPath(
  points: readonly Vec2[],
  cornerRadius = 5,
): string {
  const normalizedPoints = normalizePoints(points);

  if (normalizedPoints.length < 2) {
    return '';
  }

  const [firstPoint, secondPoint] = normalizedPoints;

  if (normalizedPoints.length === 2) {
    return `M ${firstPoint.x},${firstPoint.y} L ${secondPoint.x},${secondPoint.y}`;
  }

  let path = `M ${firstPoint.x},${firstPoint.y}`;

  for (let index = 1; index < normalizedPoints.length - 1; index++) {
    const previousPoint = normalizedPoints[index - 1];
    const cornerPoint = normalizedPoints[index];
    const nextPoint = normalizedPoints[index + 1];

    const incomingVector = Vec2.diff(cornerPoint, previousPoint);
    const outgoingVector = Vec2.diff(nextPoint, cornerPoint);
    const incomingLength = incomingVector.length();
    const outgoingLength = outgoingVector.length();
    if (incomingLength === 0 || outgoingLength === 0) {
      continue;
    }
    const incomingDirection = incomingVector.normalized();
    const outgoingDirection = outgoingVector.normalized();
    const dotProduct = Vec2.dot(incomingDirection, outgoingDirection);

    if (dotProduct < -1 + EPSILON) {
      path += ` L ${cornerPoint.x},${cornerPoint.y}`;
      continue;
    }

    const clampedRadius = Math.min(
      cornerRadius,
      incomingLength / 2,
      outgoingLength / 2,
    );
    const curveStartPoint = cornerPoint.addScaled(
      incomingDirection,
      -clampedRadius,
    );
    const curveEndPoint = cornerPoint.addScaled(
      outgoingDirection,
      clampedRadius,
    );
    path +=
      ` L ${curveStartPoint.x},${curveStartPoint.y}` +
      ` Q ${cornerPoint.x},${cornerPoint.y}` +
      ` ${curveEndPoint.x},${curveEndPoint.y}`;
  }

  const lastPoint = normalizedPoints[normalizedPoints.length - 1];
  path += ` L ${lastPoint.x},${lastPoint.y}`;
  return path;
}
