import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondDashArrayMap,
  BondSpace,
  BondWidth,
} from 'application/render/renderers/BondPathRenderer/constants';
import { Vec2 } from 'domain/entities/vec2';
import { BondType } from 'domain/entities/CoreBond';

class SingleDoubleBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;
    const bondSpace = geometry?.bondSpace ?? BondSpace;
    const linesOffset = bondSpace / 2;

    let sectionsNumber =
      Vec2.dist(startPosition, endPosition) /
      Number((bondSpace + bondWidth).toFixed());
    if (!(sectionsNumber & 1)) {
      sectionsNumber += 1;
    }

    let path = '';
    let midLineStartPosition = startPosition;
    for (let i = 1; i <= sectionsNumber; ++i) {
      const midLineEndPosition = Vec2.lc2(
        startPosition,
        (sectionsNumber - i) / sectionsNumber,
        endPosition,
        i / sectionsNumber,
      );
      if (i & 1) {
        path += `
          M${midLineStartPosition.x},${midLineStartPosition.y}
          L${midLineEndPosition.x},${midLineEndPosition.y}
        `;
      } else {
        const topLineStartPosition = midLineStartPosition.addScaled(
          firstHalfEdge.leftNormal,
          linesOffset,
        );
        const topLineEndPosition = midLineEndPosition.addScaled(
          firstHalfEdge.leftNormal,
          linesOffset,
        );
        const bottomLineStartPosition = midLineStartPosition.addScaled(
          firstHalfEdge.leftNormal,
          -linesOffset,
        );
        const bottomLineEndPosition = midLineEndPosition.addScaled(
          firstHalfEdge.leftNormal,
          -linesOffset,
        );
        path += `
          M${topLineStartPosition.x},${topLineStartPosition.y}
          L${topLineEndPosition.x},${topLineEndPosition.y}
          M${bottomLineStartPosition.x},${bottomLineStartPosition.y}
          L${bottomLineEndPosition.x},${bottomLineEndPosition.y}
        `;
      }
      midLineStartPosition = midLineEndPosition;
    }

    const svgPath: SVGPathAttributes = {
      d: path,
      attrs: {
        'stroke-dasharray': BondDashArrayMap[BondType.SingleDouble],
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default SingleDoubleBondPathRenderer;
