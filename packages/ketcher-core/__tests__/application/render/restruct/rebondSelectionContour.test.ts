import { vi } from 'vitest';
import ReBond from 'application/render/restruct/rebond';
import type { Render } from 'application/render/raphaelRender';
import { Bond, Vec2 } from 'domain/entities';

// Straight horizontal bond from x = 0 to x = 40, so the expected values can be
// worked out by hand from the contour formula.
const bondLength = 40;
const bondThickness = 2;
const bondSpacingInPx = 6;
const stereoBondWidth = 6;

function createReBond(stereo: number = Bond.PATTERN.STEREO.NONE) {
  const bond = new Bond({
    begin: 0,
    end: 1,
    type: Bond.PATTERN.TYPE.SINGLE,
    stereo,
  });
  bond.hb1 = 0;
  bond.hb2 = 1;
  bond.angle = 0;
  return new ReBond(bond);
}

function createFakeRender() {
  const path = vi.fn();
  const render = {
    options: { bondThickness, bondSpacingInPx, stereoBondWidth },
    paper: { path },
    ctab: {
      molecule: {
        halfBonds: new Map([
          [0, { p: new Vec2(0, 0) }],
          [1, { p: new Vec2(bondLength, 0) }],
        ]),
      },
    },
  } as unknown as Render;
  return { render, path };
}

function pathNumbers(pathString: string) {
  return (pathString.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
}

// x range of the drawn path: M p0 L p1 C c1 c2 p2 L p3 C c4 c5 p0
function drawnXRange(pathString: string) {
  const n = pathNumbers(pathString);
  const point = (i: number) => ({ x: n[i * 2], y: n[i * 2 + 1] });
  const cubic = (from: number, to: number) => {
    const [p0, c1, c2, p3] = [
      point(from),
      point(from + 1),
      point(from + 2),
      point(to),
    ];
    return Array.from({ length: 101 }, (_, i) => {
      const t = i / 100;
      const u = 1 - t;
      return (
        u ** 3 * p0.x +
        3 * u ** 2 * t * c1.x +
        3 * u * t ** 2 * c2.x +
        t ** 3 * p3.x
      );
    });
  };
  const xs = [
    point(0).x,
    point(1).x,
    ...cubic(1, 4),
    point(5).x,
    ...cubic(5, 8),
  ];
  return { min: Math.min(...xs), max: Math.max(...xs) };
}

const expectPoints = (actual: Vec2[], expected: number[][]) => {
  expect(actual).toHaveLength(expected.length);
  expected.forEach(([x, y], i) => {
    expect(actual[i].x).toBeCloseTo(x);
    expect(actual[i].y).toBeCloseTo(y);
  });
};

describe('ReBond selection contour', () => {
  describe('hit area (getSelectionPoints)', () => {
    it('keeps the full rounded end of a regular bond', () => {
      const { render } = createFakeRender();

      // half width = bondSpacing + bondThickness + 0.5 + 2 = 10.5, contour
      // points sit 2 inside the bond ends (x = 38 and x = 2)
      expectPoints(createReBond().getSelectionPoints(render), [
        [48.5, 10.5],
        [38, 10.5],
        [2, 10.5],
        [-8.5, 10.5],
        [-8.5, -10.5],
        [2, -10.5],
        [48.5, -10.5],
        [38, -10.5],
      ]);
    });

    it('keeps the full rounded end of a stereo bond', () => {
      const { render } = createFakeRender();

      // addEnd = 6 + 8 / 6 + 2, addStart = 6 * 0.5 + 2, no inset
      const addEnd = 6 + 8 / 6 + 2;
      expectPoints(
        createReBond(Bond.PATTERN.STEREO.UP).getSelectionPoints(render),
        [
          [40 + addEnd, addEnd],
          [40, addEnd],
          [0, 5],
          [-5, 5],
          [-5, -5],
          [0, -5],
          [40 + addEnd, -addEnd],
          [40, -addEnd],
        ],
      );
    });

    it('keeps the highlight contour (right-click colour, RNA preset outline)', () => {
      const { render } = createFakeRender();

      expectPoints(createReBond().getSelectionPoints(render, true), [
        [45.5, 8.5],
        [37, 8.5],
        [3, 8.5],
        [-5.5, 8.5],
        [-5.5, -8.5],
        [3, -8.5],
        [45.5, -8.5],
        [37, -8.5],
      ]);
    });
  });

  describe('drawn plate (getSelectionContour)', () => {
    it('does not reach beyond the bond end points for a regular bond', () => {
      const { render, path } = createFakeRender();

      createReBond().getSelectionContour(render, false);

      const { min, max } = drawnXRange(path.mock.calls[0][0]);
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(bondLength);
      // the rounded tip stops a tenth of the bond length short of each end
      expect(min).toBeCloseTo(0.1 * bondLength, 1);
      expect(max).toBeCloseTo(0.9 * bondLength, 1);
    });

    it.each([40, 80])(
      'stops a tenth of its length short of each end, so two bonds of length %i sharing an atom leave a gap of a fifth of it',
      (length) => {
        const { render, path } = createFakeRender();
        render.ctab.molecule.halfBonds.set(1, {
          p: new Vec2(length, 0),
        } as never);

        createReBond().getSelectionContour(render, false);

        const { min, max } = drawnXRange(path.mock.calls[0][0]);
        // the plate stops `min` short of the atom at x = 0 and `length - max`
        // short of the atom at x = length; two bonds meeting at one atom add
        // up to the visible gap
        const gapAtAtom = min + (length - max);
        expect(gapAtAtom).toBeCloseTo(0.2 * length, 1);
      },
    );

    it('is half as wide as the click hit area', () => {
      const { render, path } = createFakeRender();
      const reBond = createReBond();

      reBond.getSelectionContour(render, false);

      // M startTop: the y offset from the bond axis is the half width
      const [, drawnHalfWidth] = pathNumbers(path.mock.calls[0][0]);
      const [, hitAreaTop] = reBond.getSelectionPoints(render);
      expect(drawnHalfWidth).toBeCloseTo(5.25);
      expect(drawnHalfWidth).toBeCloseTo(hitAreaTop.y / 2);
    });

    it('does not reach beyond the bond end points for a stereo bond', () => {
      const { render, path } = createFakeRender();

      createReBond(Bond.PATTERN.STEREO.UP).getSelectionContour(render, false);

      const { min, max } = drawnXRange(path.mock.calls[0][0]);
      expect(min).toBeGreaterThanOrEqual(-1e-6);
      expect(max).toBeLessThanOrEqual(bondLength + 1e-6);
    });

    // e.g. a bond between two wide labels: the half-bond points are close
    it.each([10, 15, 17, 25])(
      'stays inside a short bond of length %i without turning inside out',
      (length) => {
        const { render, path } = createFakeRender();
        render.ctab.molecule.halfBonds.set(1, {
          p: new Vec2(length, 0),
        } as never);

        createReBond().getSelectionContour(render, false);

        const { min, max } = drawnXRange(path.mock.calls[0][0]);
        expect(min).toBeGreaterThanOrEqual(-1e-6);
        expect(max).toBeLessThanOrEqual(length + 1e-6);
        // the straight sides keep a positive length: M startTop L endTop
        const [startTopX, , endTopX] = pathNumbers(path.mock.calls[0][0]);
        expect(startTopX).toBeGreaterThan(endTopX);
      },
    );

    it('draws the highlight plate with the full rounded end, as before', () => {
      const { render, path } = createFakeRender();

      createReBond().getSelectionContour(render, true);

      expect(pathNumbers(path.mock.calls[0][0])).toEqual(
        [
          [37, 8.5],
          [3, 8.5],
          [-5.5, 8.5],
          [-5.5, -8.5],
          [3, -8.5],
          [37, -8.5],
          [45.5, -8.5],
          [45.5, 8.5],
          [37, 8.5],
        ]
          .flat()
          .map((value) => expect.closeTo(value, 5)),
      );
    });
  });
});
