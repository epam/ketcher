import { vi } from 'vitest';
import ReAtom from 'application/render/restruct/reatom';
import type { Render } from 'application/render/raphaelRender';
import type { ReStruct } from 'application/render';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Struct, Vec2 } from 'domain/entities';

const fontszInPx = 13;
const selectionStyle = { fill: '#57FF8F', stroke: '#57FF8F' };
const selectionOutlineStyle = {
  fill: '#2FD06A',
  stroke: '#2FD06A',
  'stroke-width': 2,
};
const hoverStyle = { fill: '#CCFFDD', stroke: '#0097A8', 'stroke-width': 1.2 };

function createAtomAndRender() {
  const struct = new Struct();
  const atom = new Atom({ label: 'C', pp: new Vec2(0, 0, 0) });
  struct.atoms.add(atom);

  const attr = vi.fn();
  const circle = vi.fn((_x: number, _y: number, _radius: number) => ({
    attr,
  }));
  const options: Partial<RenderOptions> = {
    microModeScale: 1,
    fontszInPx,
    radiusScaleFactor: 0.38,
    atomSelectionPlateRadius: fontszInPx,
    selectionStyle,
    selectionOutlineStyle,
    hoverStyle,
  };
  const ctab = { sgroups: new Map(), molecule: struct } as unknown as ReStruct;
  const render = { options, paper: { circle }, ctab } as unknown as Render;
  Object.assign(ctab, { render });

  return { reatom: new ReAtom(atom), render, ctab, circle, attr };
}

describe('ReAtom plate of an unlabelled atom', () => {
  it('draws the selection circle smaller than the hit radius, without an outline', () => {
    const { reatom, ctab, circle, attr } = createAtomAndRender();

    reatom.makeSelectionPlate(ctab);

    const [, , radius] = circle.mock.calls[0];
    expect(radius).toBeGreaterThan(0);
    expect(radius).toBeLessThan(fontszInPx);
    expect(attr).toHaveBeenCalledWith({ ...selectionStyle, stroke: 'none' });
  });

  it('draws the outline under the selection circle: same circle, darker and wider stroke', () => {
    const plate = createAtomAndRender();
    plate.reatom.makeSelectionPlate(plate.ctab);
    const outline = createAtomAndRender();
    outline.reatom.makeSelectionOutline(outline.ctab);

    expect(outline.circle.mock.calls[0]).toEqual(plate.circle.mock.calls[0]);
    expect(outline.attr).toHaveBeenCalledWith(selectionOutlineStyle);
  });

  it('draws the hover circle as small as the selection circle', () => {
    const selected = createAtomAndRender();
    selected.reatom.makeSelectionPlate(selected.ctab);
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
