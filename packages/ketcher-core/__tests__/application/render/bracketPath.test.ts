import { Vec2 } from 'domain/entities/vec2';
import { getBracketPath } from 'application/render/bracketPath';

describe('getBracketPath', () => {
  // A left bracket: its line at x = 10, its arms 4 to the right
  const getPath = (shape: Parameters<typeof getBracketPath>[0]) =>
    getBracketPath(shape, new Vec2(10, 0), new Vec2(10, 100), new Vec2(4, 0));
  const getPoints = (path: string) =>
    [...path.matchAll(/([\d.-]+),([\d.-]+)/g)].map(([, x, y]) => [
      Number(x),
      Number(y),
    ]);

  it('draws square brackets with their arms inward', () => {
    expect(getPoints(getPath('square'))).toEqual([
      [14, 0],
      [10, 0],
      [10, 100],
      [14, 100],
    ]);
  });

  it('draws an arc that is half inside and half outside the line', () => {
    const [start, control, , end] = getPoints(getPath('parenthetic'));
    expect([start, end]).toEqual([
      [12, 0],
      [12, 100],
    ]);
    // The middle of a cubic curve
    expect(0.25 * start[0] + 0.75 * control[0]).toBeCloseTo(8, 2);
  });

  it('draws a brace with its tip outward in the middle', () => {
    const points = getPoints(getPath('curly'));
    expect(points[0]).toEqual([12, 0]);
    expect(points.at(-1)).toEqual([12, 100]);
    expect(points).toContainEqual([8, 50]);
  });
});
