import type { BracketShape } from 'domain/entities/bracketShape';
import type { Vec2 } from 'domain/entities/vec2';
import { toFixed } from 'utilities';

// An arc and a brace stand half inside and half outside the line of the square
// bracket, as Indigo draws them.
const HALF = 0.5;
// How far out the control points of an arc are, for its middle to be at HALF
const ARC_CONTROL = 5 / 6;

/**
 * An SVG path for a bracket, in canvas coordinates.
 * @param start One end of the line of the square bracket
 * @param end The other end
 * @param arm From that line to the tips of the square bracket, so inward
 */
export function getBracketPath(
  shape: BracketShape,
  start: Vec2,
  end: Vec2,
  arm: Vec2,
): string {
  const line = end.sub(start);
  // A point by its place along the line, from 0 to 1, and out in arm lengths
  const at = (along: number, out: number) => {
    const { x, y } = start.addScaled(line, along).addScaled(arm, -out);
    return `${toFixed(x)},${toFixed(y)}`;
  };

  switch (shape) {
    case 'parenthetic':
      return `M${at(0, -HALF)}C${at(0.25, ARC_CONTROL)} ${at(0.75, ARC_CONTROL)} ${at(1, -HALF)}`;
    case 'curly':
      return [
        `M${at(0, -HALF)}C${at(0, -0.1)} ${at(0.05, 0)} ${at(0.12, 0)}`,
        `L${at(0.38, 0)}C${at(0.45, 0)} ${at(0.49, 0.1)} ${at(0.5, HALF)}`,
        `C${at(0.51, 0.1)} ${at(0.55, 0)} ${at(0.62, 0)}`,
        `L${at(0.88, 0)}C${at(0.95, 0)} ${at(1, -0.1)} ${at(1, -HALF)}`,
      ].join('');
    default:
      return `M${at(0, -1)}L${at(0, 0)}L${at(1, 0)}L${at(1, -1)}`;
  }
}
