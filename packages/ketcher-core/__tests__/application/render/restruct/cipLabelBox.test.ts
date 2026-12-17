import ReAtom from 'application/render/restruct/reatom';
import { Render } from 'application/render';
import { ReStruct } from 'application/render/restruct';
import type { RenderOptions } from 'application/render/render.types';
import { StereoColoringType } from 'application/render/restruct/generalEnumTypes';
import utility from 'application/render/util';
import Visel from 'application/render/restruct/visel';
import { Atom, Bond, Struct, Vec2 } from 'domain/entities';
import { AtomCIP, BondCIP } from 'domain/entities/types';

// jsdom has no layout, so this paper keeps each element's box itself and
// moves it on translateAbs, which is all the label placement needs. Text gets
// one 20 × 10 tspan per line, each with its box before translation.
type Box = { x: number; y: number; width: number; height: number };
const SVG_NS = 'http://www.w3.org/2000/svg';
const LINE_HEIGHT = 10;

function fakeElement(
  box: Box,
  node = document.createElementNS(SVG_NS, 'text'),
) {
  const element = {
    box: { ...box },
    delta: { x: 0, y: 0 },
    node,
    attr: vi.fn((nameOrAttrs?: unknown) =>
      typeof nameOrAttrs === 'string' ? undefined : element,
    ),
    getBBox: (isWithoutTransform?: boolean) =>
      isWithoutTransform
        ? { ...element.box }
        : {
            ...element.box,
            x: element.box.x + element.delta.x,
            y: element.box.y + element.delta.y,
          },
    translateAbs(dx: number, dy: number) {
      element.delta.x += dx;
      element.delta.y += dy;
      return element;
    },
    toFront: () => element,
    insertBefore: vi.fn(),
  };
  return element;
}

function fakeText(x: number, y: number, text = '') {
  const lines = text.split('\n');
  const top = y - (LINE_HEIGHT * lines.length) / 2;
  const node = document.createElementNS(SVG_NS, 'text');
  lines.forEach((line, index) => {
    const tspan = document.createElementNS(SVG_NS, 'tspan');
    tspan.textContent = line;
    const lineBox = {
      x: x - 10,
      y: top + LINE_HEIGHT * index,
      width: 20,
      height: LINE_HEIGHT,
    };
    Object.assign(tspan, { getBBox: () => ({ ...lineBox }) });
    node.appendChild(tspan);
  });
  return fakeElement(
    { x: x - 10, y: top, width: 20, height: LINE_HEIGHT * lines.length },
    node,
  );
}

type FakeItem = {
  getBBox: () => Box;
  translateAbs: (dx: number, dy: number) => unknown;
};

function fakeSet() {
  const items: FakeItem[] = [];
  const set = {
    items,
    attr: vi.fn().mockReturnThis(),
    push(...elements: FakeItem[]) {
      items.push(...elements);
      return set;
    },
    getBBox(): Box {
      const boxes = items.map((i) => i.getBBox());
      const x0 = Math.min(...boxes.map((b) => b.x));
      const y0 = Math.min(...boxes.map((b) => b.y));
      const x1 = Math.max(...boxes.map((b) => b.x + b.width));
      const y1 = Math.max(...boxes.map((b) => b.y + b.height));
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    },
    translateAbs(dx: number, dy: number) {
      items.forEach((i) => i.translateAbs(dx, dy));
      return set;
    },
    toFront: () => set,
    insertBefore: vi.fn(),
  };
  return set;
}

const fakePaper = {
  text: fakeText,
  rect: (x: number, y: number, width: number, height: number) =>
    fakeElement({ x, y, width, height }),
  path: () => fakeElement({ x: 0, y: 0, width: 0, height: 0 }),
  set: fakeSet,
};

const options = {
  microModeScale: 40,
  zoom: 1,
  lineWidth: 1,
  fontszInPx: 13,
  fontszsubInPx: 10,
  colorStereogenicCenters: StereoColoringType.LabelsOnly,
  autoFadeOfStereoLabels: true,
  ignoreChiralFlag: true,
  offset: null,
} as unknown as RenderOptions;

function createRestruct(molecule: Struct) {
  const restruct = {
    molecule,
    addReObjectPath: vi.fn(),
  } as unknown as ReStruct;
  (restruct as unknown as { render: unknown }).render = {
    paper: fakePaper,
    options,
    ctab: restruct,
  };
  return restruct;
}

function expectBoxShift(
  moved: { p0: Vec2; p1: Vec2 },
  base: { p0: Vec2; p1: Vec2 },
  offset: Vec2,
) {
  expect(moved.p0.x - base.p0.x).toBeCloseTo(offset.x);
  expect(moved.p0.y - base.p0.y).toBeCloseTo(offset.y);
  expect(moved.p1.x - base.p1.x).toBeCloseTo(offset.x);
  expect(moved.p1.y - base.p1.y).toBeCloseTo(offset.y);
}

function drawAtomCip(cipLabelOffset?: Vec2) {
  const molecule = new Struct();
  const atom = new Atom({
    label: 'C',
    pp: new Vec2(2, 3),
    cip: AtomCIP.R,
    cipLabelOffset,
  });
  const aid = molecule.atoms.add(atom);
  const reatom = new ReAtom(atom);
  vi.spyOn(reatom, 'setHover').mockImplementation(() => undefined);

  reatom.show(createRestruct(molecule), aid, options);

  if (!reatom.cip) {
    throw new Error('Expected a CIP label');
  }
  return reatom.cip;
}

describe('canvasBoxToModel', () => {
  it('scales a paper box to model units', () => {
    const box = utility.canvasBoxToModel(
      { x: 40, y: 80, width: 20, height: 40 },
      { microModeScale: 40 },
    );

    expect([box.p0.x, box.p0.y, box.p1.x, box.p1.y]).toEqual([1, 2, 1.5, 3]);
  });
});

describe('atom CIP label box', () => {
  it('records the label box near the atom, in model units', () => {
    const { box } = drawAtomCip();

    expect(box.contains(new Vec2(2, 3), 1)).toBe(true);
  });

  it('marks the label with a test id and its atom id', () => {
    const { text } = drawAtomCip();

    expect(text.node.dataset.testid).toBe('cip-label');
    expect(text.node.dataset.atomId).toBe('0');
  });

  it('drops the label box when redrawn without a CIP value', () => {
    const molecule = new Struct();
    const atom = new Atom({ label: 'C', pp: new Vec2(2, 3), cip: AtomCIP.R });
    const aid = molecule.atoms.add(atom);
    const reatom = new ReAtom(atom);
    vi.spyOn(reatom, 'setHover').mockImplementation(() => undefined);
    const restruct = createRestruct(molecule);
    reatom.show(restruct, aid, options);

    atom.cip = null;
    reatom.show(restruct, aid, options);

    expect(reatom.cip).toBeUndefined();
  });

  it('shifts the label box by the offset', () => {
    const offset = new Vec2(1.5, -0.5);

    expectBoxShift(drawAtomCip(offset).box, drawAtomCip().box, offset);
  });
});

describe('bond CIP label box', () => {
  it('records a box centred on the label anchor, in model units', () => {
    const molecule = new Struct();
    const bond = new Bond({ begin: 0, end: 1, type: Bond.PATTERN.TYPE.DOUBLE });
    bond.cip = BondCIP.E;
    const anchor = new Vec2(2, 3);

    const label = utility.drawCIPLabel({
      atomOrBond: bond,
      position: anchor,
      restruct: createRestruct(molecule),
      visel: new Visel('bond'),
    });

    expect(label.box.centre().x).toBeCloseTo(anchor.x);
    expect(label.box.centre().y).toBeCloseTo(anchor.y);
  });

  it('passes the bond centre plus the offset to drawCIPLabel', () => {
    const molecule = new Struct();
    const a1 = molecule.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0), fragment: 0 }),
    );
    const a2 = molecule.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(2, 0), fragment: 0 }),
    );
    const bond = new Bond({
      begin: a1,
      end: a2,
      type: Bond.PATTERN.TYPE.DOUBLE,
      cipLabelOffset: new Vec2(0.5, 1),
    });
    bond.cip = BondCIP.E;
    const bid = molecule.bonds.add(bond);
    molecule.initHalfBonds();
    molecule.initNeighbors();
    molecule.updateHalfBonds([a1, a2]);
    const render = new Render(
      document as unknown as HTMLElement,
      {
        scale: 40,
        width: 100,
        height: 100,
      } as unknown as RenderOptions,
    );
    const restruct = new ReStruct(molecule, render);
    const drawCIPLabel = vi.spyOn(utility, 'drawCIPLabel').mockReturnValue({
      text: {
        node: document.createElementNS('http://www.w3.org/2000/svg', 'text'),
      },
    } as never);
    const rebond = restruct.bonds.get(bid);
    if (!rebond) {
      throw new Error('Expected a ReBond');
    }

    rebond.show(restruct, bid, render.options);

    const { position } = drawCIPLabel.mock.calls[0][0];
    expect([position.x, position.y]).toEqual([1.5, 1]);
    const node = rebond.cip?.text.node;
    expect(node?.dataset.testid).toBe('cip-label');
    expect(node?.dataset.bondId).toBe(String(bid));
    drawCIPLabel.mockRestore();
  });
});

type FakeElement = ReturnType<typeof fakeElement>;

// Draws an atom with an or1 label and atom-mapping text below it, so the
// annotation block has two lines: "or1" and ".1.".
function drawAtomStereo(stereoLabelOffset?: Vec2) {
  const molecule = new Struct();
  const atom = new Atom({
    label: 'C',
    pp: new Vec2(2, 3),
    cip: AtomCIP.S,
    stereoLabel: 'or1',
    aam: 1,
    stereoLabelOffset,
  });
  const aid = molecule.atoms.add(atom);
  const reatom = new ReAtom(atom);
  vi.spyOn(reatom, 'setHover').mockImplementation(() => undefined);
  const restruct = createRestruct(molecule);

  reatom.show(restruct, aid, options);

  // The annotation block is the added path whose first line is the label.
  const block = vi
    .mocked(restruct.addReObjectPath)
    .mock.calls.map((call) => call[2] as FakeElement)
    .find((path) => path.node?.firstChild?.textContent === 'or1');
  if (!block) {
    throw new Error('Expected the annotation block');
  }
  const stereoLine = block.node.firstChild as SVGTSpanElement;
  if (!reatom.stereo || !reatom.cip) {
    throw new Error('Expected a stereo label and a CIP label');
  }
  return { reatom, stereo: reatom.stereo, block, stereoLine };
}

function lineCanvasBox(block: FakeElement, line: SVGTSpanElement) {
  const box = (line as unknown as { getBBox: () => Box }).getBBox();
  return { ...box, x: box.x + block.delta.x, y: box.y + block.delta.y };
}

describe('enhanced stereo label', () => {
  it('records the box of the block first line when not moved', () => {
    const { stereo, block, stereoLine } = drawAtomStereo();

    const line = lineCanvasBox(block, stereoLine);
    const expected = utility.canvasBoxToModel(
      {
        x: line.x - 1,
        y: line.y - 1,
        width: line.width + 2,
        height: line.height + 2,
      },
      options,
    );
    expect(stereo.box).toEqual(expected);
    expect(stereoLine.textContent).toBe('or1');
    expect(stereoLine.dataset.testid).toBe('stereo-label');
    expect(stereoLine.dataset.atomId).toBe('0');
  });

  it('draws nothing extra and keeps the line painted when not moved', () => {
    const { stereo, stereoLine } = drawAtomStereo();

    const items = (stereo.path as unknown as { items: unknown[] }).items;
    expect(items).toEqual([stereo.rectangle]);
    expect(stereoLine.getAttribute('fill-opacity')).not.toBe('0');
  });

  it('draws a moved label on its own, shifted by the offset', () => {
    const offset = new Vec2(1.5, -0.5);
    const base = drawAtomStereo();
    const moved = drawAtomStereo(offset);

    expectBoxShift(moved.stereo.box, base.stereo.box, offset);
    expect(moved.stereoLine.getAttribute('fill-opacity')).toBe('0');
    expect(moved.stereoLine.dataset.testid).toBeUndefined();
    const label = (moved.stereo.path as unknown as { items: FakeElement[] })
      .items[0];
    expect(label.node.dataset.testid).toBe('stereo-label');
  });

  it('keeps the atom-mapping text and the CIP label in place when moved', () => {
    const base = drawAtomStereo();
    const moved = drawAtomStereo(new Vec2(1.5, -0.5));

    expect(moved.block.getBBox()).toEqual(base.block.getBBox());
    expect(moved.reatom.cip?.box).toEqual(base.reatom.cip?.box);
  });

  it('records no label when the atom has none', () => {
    const molecule = new Struct();
    const atom = new Atom({ label: 'C', pp: new Vec2(2, 3), aam: 1 });
    const aid = molecule.atoms.add(atom);
    const reatom = new ReAtom(atom);
    vi.spyOn(reatom, 'setHover').mockImplementation(() => undefined);

    reatom.show(createRestruct(molecule), aid, options);

    expect(reatom.stereo).toBeUndefined();
  });
});
