import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondDashArrayMap,
  BondSpace,
  BondWidth,
} from 'application/render/renderers/BondPathRenderer/constants';
import { getBondLineShift } from 'application/render/restruct/rebond';
import { BondType } from 'domain/entities/CoreBond';

class DoubleBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    shift: number,
    type?: BondType,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge, secondHalfEdge } =
      bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;
    const bondSpace = geometry?.bondSpace ?? BondSpace;
    const linesOffset = bondSpace / 2;

    const firstLinePartShift = linesOffset + shift * linesOffset;
    const secondLinePartShift = -linesOffset + shift * linesOffset;

    let firstLineStartPosition = startPosition.addScaled(
      firstHalfEdge.leftNormal,
      firstLinePartShift,
    );
    let firstLineEndPosition = endPosition.addScaled(
      firstHalfEdge.leftNormal,
      firstLinePartShift,
    );
    let secondLineStartPosition = startPosition.addScaled(
      firstHalfEdge.leftNormal,
      secondLinePartShift,
    );
    let secondLineEndPosition = endPosition.addScaled(
      firstHalfEdge.leftNormal,
      secondLinePartShift,
    );

    if (shift > 0) {
      firstLineStartPosition = firstHalfEdge.firstAtom.renderer?.isLabelVisible
        ? firstLineStartPosition
        : firstLineStartPosition.addScaled(
            firstHalfEdge.direction,
            bondSpace *
              getBondLineShift(
                firstHalfEdge.cosToRightNeighborHalfEdge,
                firstHalfEdge.sinToRightNeighborHalfEdge,
              ),
          );

      firstLineEndPosition = firstHalfEdge.secondAtom.renderer?.isLabelVisible
        ? firstLineEndPosition
        : firstLineEndPosition.addScaled(
            firstHalfEdge.direction,
            -bondSpace *
              getBondLineShift(
                secondHalfEdge.cosToLeftNeighborHalfEdge,
                secondHalfEdge.sinToLeftNeighborHalfEdge,
              ),
          );
    } else if (shift < 0) {
      secondLineStartPosition = firstHalfEdge.firstAtom.renderer?.isLabelVisible
        ? secondLineStartPosition
        : secondLineStartPosition.addScaled(
            firstHalfEdge.direction,
            bondSpace *
              getBondLineShift(
                firstHalfEdge.cosToLeftNeighborHalfEdge,
                firstHalfEdge.sinToLeftNeighborHalfEdge,
              ),
          );

      secondLineEndPosition = firstHalfEdge.secondAtom.renderer?.isLabelVisible
        ? secondLineEndPosition
        : secondLineEndPosition.addScaled(
            firstHalfEdge.direction,
            -bondSpace *
              getBondLineShift(
                secondHalfEdge.cosToRightNeighborHalfEdge,
                secondHalfEdge.sinToRightNeighborHalfEdge,
              ),
          );
    }

    const strokeDasharray =
      type === undefined ? 'none' : BondDashArrayMap[type];
    if (type === BondType.Double || type === BondType.DoubleAromatic) {
      const svgPath: SVGPathAttributes = {
        d: `
          M${firstLineStartPosition.x},${firstLineStartPosition.y}
          L${firstLineEndPosition.x},${firstLineEndPosition.y}
          M${secondLineStartPosition.x},${secondLineStartPosition.y}
          L${secondLineEndPosition.x},${secondLineEndPosition.y}
        `,
        attrs: {
          stroke: 'black',
          'stroke-dasharray': strokeDasharray,
          'stroke-width': `${bondWidth}`,
        },
      };

      return [svgPath];
    } else {
      const solidAttributes = {
        stroke: 'black',
        'stroke-width': `${bondWidth}`,
      };
      const dashedAttributes = {
        'stroke-dasharray': strokeDasharray,
        'stroke-width': `${bondWidth}`,
      };

      const firstSvgPath: SVGPathAttributes = {
        d: `
          M${firstLineStartPosition.x},${firstLineStartPosition.y}
          L${firstLineEndPosition.x},${firstLineEndPosition.y}
        `,
        attrs: shift > 0 ? dashedAttributes : solidAttributes,
      };

      const secondSvgPath: SVGPathAttributes = {
        d: `
          M${secondLineStartPosition.x},${secondLineStartPosition.y}
          L${secondLineEndPosition.x},${secondLineEndPosition.y}
        `,
        attrs: shift > 0 ? solidAttributes : dashedAttributes,
      };

      return shift > 0
        ? [firstSvgPath, secondSvgPath]
        : [secondSvgPath, firstSvgPath];
    }
  }
}

export default DoubleBondPathRenderer;
