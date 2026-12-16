import ReAtom from 'application/render/restruct/reatom';
import { Render } from 'application/render';
import { ReStruct } from 'application/render/restruct';
import type { RenderOptions } from 'application/render/render.types';
import { StereoColoringType } from 'application/render/restruct/generalEnumTypes';
import utility from 'application/render/util';
import { Atom, Bond, Struct, Vec2 } from 'domain/entities';
import { AtomCIP, BondCIP } from 'domain/entities/types';

// jsdom has no layout, so this paper keeps each element's box itself and
// moves it on translateAbs, which is all the CIP placement needs.
type Box = { x: number; y: number; width: number; height: number };

function fakeElement(box: Box) {
  const element = {
    box: { ...box },
    node: document.createElementNS('http://www.w3.org/2000/svg', 'text'),
    attr: vi.fn().mockReturnThis(),
    getBBox: () => ({ ...element.box }),
    translateAbs(dx: number, dy: number) {
      element.box.x += dx;
      element.box.y += dy;
      return element;
    },
    toFront: () => element,
    insertBefore: vi.fn(),
  };
  return element;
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
  text: (x: number, y: number) =>
    fakeElement({ x: x - 10, y: y - 5, width: 20, height: 10 }),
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

describe('canvasBoxToModel', () => {
  it('scales a paper box to model units', () => {
    const box = utility.canvasBoxToModel(
      { x: 40, y: 80, width: 20, height: 40 } as never,
      { microModeScale: 40 },
    );

    expect([box.p0.x, box.p0.y, box.p1.x, box.p1.y]).toEqual([1, 2, 1.5, 3]);
  });
});

describe('atom CIP label box', () => {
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

  it('records the label box near the atom, in model units', () => {
    const { box } = drawAtomCip();

    expect(box.contains(new Vec2(2, 3), 1)).toBe(true);
  });

  it('marks the label with a test id and its atom id', () => {
    const { text } = drawAtomCip();

    expect(text.node.getAttribute('data-testid')).toBe('cip-label');
    expect(text.node.getAttribute('data-atom-id')).toBe('0');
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
      visel: { add: vi.fn() } as never,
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
    expect(node?.getAttribute('data-testid')).toBe('cip-label');
    expect(node?.getAttribute('data-bond-id')).toBe(String(bid));
    drawCIPLabel.mockRestore();
  });
});
