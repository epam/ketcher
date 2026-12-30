import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondWidth,
} from 'application/render/renderers/BondPathRenderer/constants';

class DoubleCisTransBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;

    const normal = firstHalfEdge.leftNormal;

    const firstLineStart = startPosition.addScaled(normal, bondWidth);
    const firstLineEnd = endPosition.addScaled(normal, -bondWidth);
    const secondLineStart = startPosition.addScaled(normal, -bondWidth);
    const secondLineEnd = endPosition.addScaled(normal, bondWidth);

    const svgPath: SVGPathAttributes = {
      d: `
          M${firstLineStart.x},${firstLineStart.y}
          L${firstLineEnd.x},${firstLineEnd.y}
          M${secondLineStart.x},${secondLineStart.y}
          L${secondLineEnd.x},${secondLineEnd.y}
        `,
      attrs: {
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default DoubleCisTransBondPathRenderer;
