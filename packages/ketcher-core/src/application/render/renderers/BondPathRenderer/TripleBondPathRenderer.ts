import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondWidth,
  BondSpace,
} from 'application/render/renderers/BondPathRenderer/constants';

class TripleBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;
    const bondSpace = geometry?.bondSpace ?? BondSpace;

    const topLineStartPosition = startPosition.addScaled(
      firstHalfEdge.leftNormal,
      bondSpace,
    );
    const topLineEndPosition = endPosition.addScaled(
      firstHalfEdge.leftNormal,
      bondSpace,
    );
    const bottomLineStartPosition = startPosition.addScaled(
      firstHalfEdge.leftNormal,
      -bondSpace,
    );
    const bottomLineEndPosition = endPosition.addScaled(
      firstHalfEdge.leftNormal,
      -bondSpace,
    );

    const svgPath: SVGPathAttributes = {
      d: `
          M${topLineStartPosition.x},${topLineStartPosition.y}
          L${topLineEndPosition.x},${topLineEndPosition.y}
          M${startPosition.x},${startPosition.y}
          L${endPosition.x},${endPosition.y}
          M${bottomLineStartPosition.x},${bottomLineStartPosition.y}
          L${bottomLineEndPosition.x},${bottomLineEndPosition.y}
        `,
      attrs: {
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default TripleBondPathRenderer;
