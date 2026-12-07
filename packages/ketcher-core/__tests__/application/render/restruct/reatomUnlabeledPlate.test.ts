import { vi } from 'vitest';
import ReAtom from 'application/render/restruct/reatom';
import type { Render } from 'application/render/raphaelRender';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Struct, Vec2 } from 'domain/entities';

const fontszInPx = 13;
const selectionStyle = { fill: '#57FF8F', stroke: '#57FF8F' };
const hoverStyle = { fill: '#CCFFDD', stroke: '#0097A8', 'stroke-width': 1.2 };

function createAtomAndRender() {
  const struct = new Struct();
  const atom = new Atom({ label: 'C', pp: new Vec2(0, 0, 0) });
  struct.atoms.add(atom);

  const attr = vi.fn();
  const circle = vi.fn(() => ({ attr }));
  const options = {
    microModeScale: 1,
    fontszInPx,
    radiusScaleFactor: 0.38,
    atomSelectionPlateRadius: fontszInPx,
    selectionStyle,
    hoverStyle,
  } as unknown as RenderOptions;
  const render = {
    options,
    paper: { circle },
    ctab: { sgroups: new Map(), molecule: struct },
  } as unknown as Render;
  (render.ctab as unknown as { render: Render }).render = render;

  return { reatom: new ReAtom(atom), render, circle, attr };
}

describe('ReAtom plate of an unlabelled atom', () => {
  it('draws the selection circle smaller than the hit radius, with an outline', () => {
    const { reatom, render, circle, attr } = createAtomAndRender();

    reatom.makeSelectionPlate(render.ctab as never);

    const [, , radius] = circle.mock.calls[0] as unknown as number[];
    expect(radius).toBeGreaterThan(0);
    expect(radius).toBeLessThan(fontszInPx);
    expect(attr).toHaveBeenCalledWith(
      expect.objectContaining({
        fill: selectionStyle.fill,
        stroke: expect.not.stringMatching(/^#57FF8F$/i),
      }),
    );
  });

  it('draws the hover circle as small as the selection circle', () => {
    const selected = createAtomAndRender();
    selected.reatom.makeSelectionPlate(selected.render.ctab as never);
    const hovered = createAtomAndRender();
    hovered.reatom.makeHoverPlate(hovered.render);

    expect(hovered.circle.mock.calls[0]).toEqual(selected.circle.mock.calls[0]);
    expect(hovered.attr).toHaveBeenCalledWith(hoverStyle);
  });

  it('keeps the full radius for the colour highlight and the outline union', () => {
    const { reatom, render, circle } = createAtomAndRender();

    reatom.getSelectionContour(render);

    expect(circle.mock.calls[0]).toEqual([0, 0, fontszInPx]);
  });
});
