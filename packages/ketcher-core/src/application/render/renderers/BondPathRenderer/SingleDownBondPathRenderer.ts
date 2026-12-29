import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondWidth,
  StereoBondWidth,
  HashSpacing,
} from 'application/render/renderers/BondPathRenderer/constants';
import type { Vec2 } from 'domain/entities/vec2';

class SingleDownBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;
    const stereoBondWidth = geometry?.stereoBondWidth ?? StereoBondWidth;

    const direction = endPosition.sub(startPosition);
    const bondLength = direction.length() + 0.2;
    const normalizedDirection = direction.normalized();
    // geometry.hashSpacing is the settings-derived multiplier (same unit as
    // molecules mode's hashSpacing setting), not an absolute pixel gap - see
    // HashSpacingMultiplier.
    const offsetBetweenLines =
      geometry?.hashSpacing !== undefined
        ? geometry.hashSpacing * bondWidth
        : HashSpacing;
    const numberOfLines =
      Math.max(
        Math.floor((bondLength - bondWidth) / (bondWidth + offsetBetweenLines)),
        0,
      ) + 2;
    const step = bondLength / (numberOfLines - 1);
    const halfOfBondEndWidth = 0.7 * stereoBondWidth;

    let path = '';

    for (let i = 0; i < numberOfLines; ++i) {
      const lineCenter: Vec2 = startPosition.addScaled(
        normalizedDirection,
        step * i,
      );
      const firstLineEnd: Vec2 = lineCenter.addScaled(
        firstHalfEdge.leftNormal,
        (halfOfBondEndWidth * (i + 0.5)) / (numberOfLines - 0.5),
      );
      const secondLineEnd: Vec2 = lineCenter.addScaled(
        firstHalfEdge.leftNormal,
        (-halfOfBondEndWidth * (i + 0.5)) / (numberOfLines - 0.5),
      );

      path += `
            M${firstLineEnd.x},${firstLineEnd.y}
            L${secondLineEnd.x},${secondLineEnd.y}
          `;
    }

    const svgPath: SVGPathAttributes = {
      d: path,
      attrs: {
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default SingleDownBondPathRenderer;
