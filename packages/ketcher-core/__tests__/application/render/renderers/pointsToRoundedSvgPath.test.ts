import { pointsToRoundedSvgPath } from 'application/render/renderers/PolymerBondRenderer/pointsToRoundedSvgPath';
import { Vec2 } from 'domain/entities/vec2';

describe('pointsToRoundedSvgPath', () => {
  it('returns an empty string for fewer than two distinct points', () => {
    expect(pointsToRoundedSvgPath([])).toBe('');
    expect(pointsToRoundedSvgPath([new Vec2(1, 2)])).toBe('');
    expect(pointsToRoundedSvgPath([new Vec2(1, 2), new Vec2(1, 2)])).toBe('');
  });

  it('draws a straight line for two points', () => {
    expect(pointsToRoundedSvgPath([new Vec2(0, 0), new Vec2(10, 5)])).toBe(
      'M 0,0 L 10,5',
    );
  });

  it.each([
    ['right->down', new Vec2(0, 0), new Vec2(10, 0), new Vec2(10, 10)],
    ['right->up', new Vec2(0, 0), new Vec2(10, 0), new Vec2(10, -10)],
    ['left->down', new Vec2(10, 0), new Vec2(0, 0), new Vec2(0, 10)],
    ['left->up', new Vec2(10, 0), new Vec2(0, 0), new Vec2(0, -10)],
    ['down->right', new Vec2(0, 0), new Vec2(0, 10), new Vec2(10, 10)],
    ['down->left', new Vec2(0, 0), new Vec2(0, 10), new Vec2(-10, 10)],
    ['up->right', new Vec2(0, 10), new Vec2(0, 0), new Vec2(10, 0)],
    ['up->left', new Vec2(0, 10), new Vec2(0, 0), new Vec2(-10, 0)],
  ])('rounds the %s turn at the corner point', (_name, p0, p1, p2) => {
    const d = pointsToRoundedSvgPath([p0, p1, p2]);

    expect(d.startsWith(`M ${p0.x},${p0.y}`)).toBe(true);
    expect(d).toContain(`Q ${p1.x},${p1.y}`);
    expect(d.endsWith(`L ${p2.x},${p2.y}`)).toBe(true);
    expect(d).not.toContain('NaN');
  });

  it('clamps the corner radius to half of a short segment', () => {
    const d = pointsToRoundedSvgPath([
      new Vec2(0, 0),
      new Vec2(4, 0),
      new Vec2(4, 10),
    ]);

    // r = min(5, 4/2, 10/2) = 2
    expect(d).toContain('L 2,0 Q 4,0 4,2');
    expect(d.endsWith('L 4,10')).toBe(true);
  });

  it('collapses collinear interior points', () => {
    const d = pointsToRoundedSvgPath([
      new Vec2(0, 0),
      new Vec2(5, 0),
      new Vec2(10, 0),
      new Vec2(10, 10),
    ]);

    expect(d.match(/Q/g)).toHaveLength(1);
    expect(d).toBe('M 0,0 L 5,0 Q 10,0 10,5 L 10,10');
  });

  it('deduplicates coincident points', () => {
    const d = pointsToRoundedSvgPath([
      new Vec2(0, 0),
      new Vec2(0, 0),
      new Vec2(10, 0),
      new Vec2(10, 10),
      new Vec2(10, 10),
    ]);

    expect(d).toBe('M 0,0 L 5,0 Q 10,0 10,5 L 10,10');
  });

  it('emits a clean line for a 180-degree reversal without NaN', () => {
    const d = pointsToRoundedSvgPath([
      new Vec2(0, 0),
      new Vec2(10, 0),
      new Vec2(5, 0),
    ]);

    expect(d).not.toContain('NaN');
    expect(d).toContain('L 10,0');
    expect(d.endsWith('L 5,0')).toBe(true);
  });

  it('honours a custom corner radius', () => {
    const d = pointsToRoundedSvgPath(
      [new Vec2(0, 0), new Vec2(20, 0), new Vec2(20, 20)],
      3,
    );

    expect(d).toContain('L 17,0 Q 20,0 20,3');
  });
});
