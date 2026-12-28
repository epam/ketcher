import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondDashArrayMap,
  BondWidth,
} from 'application/render/renderers/BondPathRenderer/constants';
import { BondType } from 'domain/entities/CoreBond';

class SingleBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    type?: BondType,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;

    const strokeDasharray =
      type === undefined ? 'none' : BondDashArrayMap[type];
    const svgPath: SVGPathAttributes = {
      d: `
          M${startPosition.x},${startPosition.y}
          L${endPosition.x},${endPosition.y}
        `,
      attrs: {
        'marker-end': type === BondType.Dative ? 'url(#arrow-marker)' : 'none',
        'stroke-dasharray': strokeDasharray,
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default SingleBondPathRenderer;
