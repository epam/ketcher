import {
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
  BondWidth,
  StereoBondWidth,
  HashSpacing,
} from 'application/render/renderers/BondPathRenderer/constants';

class SingleUpDownBondPathRenderer {
  static preparePaths(
    bondVectors: BondVectors,
    geometry?: BondGeometry,
  ): SVGPathAttributes[] {
    const { startPosition, endPosition, firstHalfEdge } = bondVectors;
    const bondWidth = geometry?.bondWidth ?? BondWidth;
    const stereoBondWidth = geometry?.stereoBondWidth ?? StereoBondWidth;

    // TODO: Ensure proper naming for variables below
    let d = endPosition.sub(startPosition);
    const length_ = d.length();
    d = d.normalized();
    // Either bonds have always used half the Down bond's hash interval
    // (0.6*BondWidth vs 1.2*BondWidth) - keep that ratio against the
    // live/default hashSpacing shared with SingleDownBondPathRenderer.
    // geometry.hashSpacing is a multiplier of bondWidth, not an absolute
    // pixel gap - see SingleDownBondPathRenderer.
    const interval =
      (geometry?.hashSpacing !== undefined
        ? geometry.hashSpacing * bondWidth
        : HashSpacing) / 2;
    const linesNumber =
      Math.max(Math.floor((length_ - bondWidth) / (bondWidth + interval)), 0) +
      2;
    const step = length_ / (linesNumber - 0.5);

    const bsp = 0.7 * stereoBondWidth;

    let path = `M${startPosition.x},${startPosition.y}`;
    for (let i = 0; i < linesNumber; ++i) {
      const sectionStartPosition = startPosition
        .addScaled(d, step * (i + 0.5))
        .addScaled(
          firstHalfEdge.leftNormal,
          ((i & 1 ? -1 : +1) * bsp * (i + 0.5)) / (linesNumber - 0.5),
        );
      path += `L${sectionStartPosition.x},${sectionStartPosition.y}`;
    }

    const svgPath: SVGPathAttributes = {
      d: path,
      attrs: {
        fill: 'none',
        'stroke-width': `${bondWidth}`,
      },
    };

    return [svgPath];
  }
}

export default SingleUpDownBondPathRenderer;
