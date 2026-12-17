import { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import { Coordinates } from 'application/editor/shared/coordinates';
import { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { SimpleObjectMode } from 'domain/entities/simpleObject';
import { Vec2 } from 'domain/entities/vec2';
import { createPolymerEditorCanvas } from '../../../helpers/dom';

const getArcMidpoints = (path: string) => {
  const numbers = (path.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
  const [, , b1x, b1y, , , , , sweepEnd, b2x, b2y, a2x, a2y] = numbers;
  const [, , , , sweepStart, a1x, a1y] = numbers.slice(13);

  const getMidpoint = (from: Vec2, to: Vec2, sweep: number) => {
    const center = Vec2.centre(from, to);
    const radius = Vec2.diff(from, center);
    const turn = sweep === 1 ? 1 : -1;

    return center.add(new Vec2(-radius.y * turn, radius.x * turn));
  };

  return {
    start: getMidpoint(new Vec2(a2x, a2y), new Vec2(a1x, a1y), sweepStart),
    end: getMidpoint(new Vec2(b1x, b1y), new Vec2(b2x, b2y), sweepEnd),
  };
};

describe('SimpleObjectRenderer line hover', () => {
  let canvas: SVGSVGElement;

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
  });

  afterEach(() => {
    canvas.remove();
  });

  it.each([
    ['left to right', new Vec2(1, 1), new Vec2(5, 1)],
    ['right to left', new Vec2(5, 1), new Vec2(1, 1)],
    ['top to bottom', new Vec2(1, 1), new Vec2(1, 5)],
    ['diagonal', new Vec2(1, 5), new Vec2(4, 1)],
  ])('draws outward caps for a %s line', (_, from, to) => {
    const line = new SimpleObject(SimpleObjectMode.line, [from, to]);
    new SimpleObjectRenderer(line).show();

    canvas
      .querySelector('[pointer-events="stroke"]')
      ?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));

    const outline = canvas.querySelector('[data-testid="simple-object"] path');
    const caps = getArcMidpoints(outline?.getAttribute('d') ?? '');
    const start = Coordinates.modelToCanvas(from);
    const end = Coordinates.modelToCanvas(to);
    const length = Vec2.dist(start, end);

    expect(Vec2.dist(caps.start, end)).toBeGreaterThan(length);
    expect(Vec2.dist(caps.end, start)).toBeGreaterThan(length);
  });
});
