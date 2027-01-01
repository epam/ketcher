import {
  checkIsSmartPropertiesExist,
  getAtomCustomQuery,
} from 'application/render/restruct';
import ReAtom from 'application/render/restruct/reatom';
import type ReStruct from 'application/render/restruct/restruct';
import type { RenderOptions } from 'application/render/render.types';
import { StereoColoringType } from 'application/render/restruct/generalEnumTypes';
import {
  Atom,
  Bond,
  FunctionalGroup,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';

describe('atom annotation DOM traversal', () => {
  it('applies stereo styling and an escaped query tooltip to the first tspan', () => {
    const atom = new Atom({
      label: 'C',
      stereoLabel: '&2',
      queryProperties: { customQuery: 'query<one>;query&two' },
    });
    const molecule = new Struct();
    const aid = molecule.atoms.add(atom);
    const reatom = new ReAtom(atom);
    const nodes: SVGElement[] = [];
    const text = vi.fn(() => {
      const node = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'text',
      );
      node.append(
        document.createElementNS('http://www.w3.org/2000/svg', 'tspan'),
        document.createElementNS('http://www.w3.org/2000/svg', 'tspan'),
      );
      nodes.push(node);
      return {
        node,
        attr: vi.fn().mockReturnThis(),
        getBBox: () => ({ x: 0, y: 0, width: 10, height: 10 }),
        translateAbs: vi.fn(),
      };
    });
    const options = {
      microModeScale: 1,
      zoom: 1,
      lineWidth: 1,
      fontszInPx: 13,
      fontszsubInPx: 10,
      colorOfAndCenters: '#123456',
      colorStereogenicCenters: StereoColoringType.LabelsOnly,
      autoFadeOfStereoLabels: true,
      ignoreChiralFlag: true,
    } as RenderOptions;
    const restruct = {
      molecule,
      render: { paper: { text }, options },
      addReObjectPath: vi.fn(),
    } as unknown as ReStruct;
    vi.spyOn(reatom, 'setHover').mockImplementation(() => undefined);

    reatom.show(restruct, aid, options);

    const annotation = nodes.at(-1);

    if (!annotation) {
      throw new Error('Expected an annotation node');
    }

    const firstSpan = annotation.firstChild as SVGElement;
    expect(firstSpan.getAttribute('fill')).toBe('#123456');
    expect(firstSpan.getAttribute('fill-opacity')).toBe('0.9');
    expect(firstSpan.getAttribute('data-tooltip')).toBe(
      'query&lt;one&gt;; query&two',
    );
    expect((annotation.lastChild as SVGElement).attributes).toHaveLength(0);
  });
});

describe('atom query properties rendering', () => {
  it.each([
    { implicitHCount: 0, expected: 'h0' },
    {
      queryProperties: { ringMembership: 0 },
      expected: 'R0',
    },
    {
      queryProperties: { ringSize: 0 },
      expected: 'r0',
    },
    {
      queryProperties: { connectivity: 0 },
      expected: 'X0',
    },
  ])('renders $expected for a zero-valued query property', (attributes) => {
    const atom = new Atom({
      label: 'C',
      ...attributes,
    });

    expect(checkIsSmartPropertiesExist(atom)).toBe(true);
    expect(
      getAtomCustomQuery({
        ...atom,
        ...atom.queryProperties,
      }),
    ).toBe(attributes.expected);
  });
});

describe('label of a contracted group', () => {
  /** Draws nitromethane with the carbon at this x; the group is at 0. */
  function drawNitroLabel(carbonX: number) {
    const struct = new Struct();
    const addAtom = (label: string, x: number) =>
      struct.atoms.add(new Atom({ label, pp: new Vec2(x, 0) }));
    const atomIds = ['N', 'O', 'O'].map((label) => addAtom(label, 0));

    struct.bonds.add(
      new Bond({
        begin: addAtom('C', carbonX),
        end: atomIds[0],
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );

    const sgroup = new SGroup(SGroup.TYPES.SUP);
    sgroup.data.name = 'NO2';
    sgroup.data.expanded = false;
    sgroup.addAttachmentPoint(
      new SGroupAttachmentPoint(atomIds[0], undefined, undefined),
    );
    sgroup.id = struct.sgroups.add(sgroup);
    atomIds.forEach((atomId) => struct.atomAddToSGroup(sgroup.id, atomId));
    struct.functionalGroups.add(new FunctionalGroup(sgroup));
    struct.initHalfBonds();
    struct.initNeighbors();

    const drawn: Array<{ text: string; x: number; y: number; node: Element }> =
      [];
    const text = (x: number, y: number, content: string) => {
      const part = {
        text: content,
        x,
        y,
        node: document.createElementNS('http://www.w3.org/2000/svg', 'text'),
      };
      const path = {
        node: part.node,
        attr: () => path,
        getBBox: () => ({ x: part.x - 5, y: part.y, width: 10, height: 10 }),
        translateAbs: (dx: number, dy: number) => {
          part.x += dx;
          part.y += dy;
        },
      };
      drawn.push(part);
      return path;
    };
    const options = {
      microModeScale: 1,
      zoom: 1,
      fontszInPx: 13,
      fontszsubInPx: 10,
    } as RenderOptions;
    const addReObjectPath = vi.fn();
    const atom = struct.atoms.get(atomIds[0]) as Atom;

    new ReAtom(atom).show(
      {
        molecule: struct,
        render: { paper: { text }, options },
        addReObjectPath,
      } as unknown as ReStruct,
      atomIds[0],
      options,
    );

    expect(addReObjectPath).toHaveBeenCalledTimes(drawn.length);

    return drawn;
  }

  it.each([
    ['right', -1, { N: 0, O: 10, 2: 20 }],
    ['left', 1, { O: -20, 2: -10, N: 0 }],
  ])('has N at the bond on the %s', (_side, carbonX, places) => {
    const drawn = drawNitroLabel(carbonX);

    expect(Object.fromEntries(drawn.map(({ text, x }) => [text, x]))).toEqual(
      places,
    );
    expect(drawn.find(({ text }) => text === '2')?.y).toBe(2);
    expect(
      drawn.flatMap(({ text, node }) =>
        node.hasAttribute('data-testid')
          ? [[text, node.getAttribute('data-sgroup-name')]]
          : [],
      ),
    ).toEqual([['N', 'NO2']]);
  });
});
