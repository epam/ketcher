import { vi } from 'vitest';
import { SGroup, type Struct } from 'domain/entities';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import { MolSerializer } from 'domain/serializers/mol/molSerializer';

// Ethane and methanol as two separate structures, each a component. Ethane
// has the order 3, methanol has no order.
const ketWithComponents = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0] },
      { label: 'C', location: [1, 0, 0] },
      { label: 'C', location: [3, 0, 0] },
      { label: 'O', location: [4, 0, 0] },
    ],
    bonds: [
      { type: 1, atoms: [0, 1] },
      { type: 1, atoms: [2, 3] },
    ],
    sgroups: [
      { type: 'COM', atoms: [0, 1], componentOrder: 3 },
      { type: 'COM', atoms: [2, 3] },
    ],
  },
});

const componentsOf = (struct: Struct) =>
  [...struct.sgroups.values()]
    .map((sgroup) => ({
      type: sgroup.type,
      atoms: [...sgroup.atoms].sort((a, b) => a - b),
      order: SGroup.getComponentOrder(sgroup),
    }))
    .sort((a, b) => a.atoms[0] - b.atoms[0]);

const expectedComponents = [
  { type: 'COM', atoms: [0, 1], order: 3 },
  { type: 'COM', atoms: [2, 3], order: null },
];

const component = (componentOrder?: unknown) => ({
  data: { componentOrder: componentOrder as number | undefined },
});

describe('component S-groups', () => {
  // Writing bracket coordinates to a Molfile asks the editor's renderer for
  // the R-group attachment points next to the group. There are none here.
  beforeEach(() => {
    vi.stubGlobal('ketcher', {
      editor: {
        render: {
          ctab: { getRGroupAttachmentPointsVBoxByAtomIds: () => null },
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the abbreviation with and without an order', () => {
    expect(SGroup.getComponentAbbreviation(component())).toBe('c');
    expect(SGroup.getComponentAbbreviation(component(1))).toBe('c1');
    expect(SGroup.getComponentAbbreviation(component(12))).toBe('c12');
  });

  it.each([0, -1, 1.5, 1000, 'abc', '', null])(
    'treats the order %p as no order',
    (value) => {
      expect(SGroup.getComponentOrder(component(value))).toBeNull();
      expect(SGroup.getComponentAbbreviation(component(value))).toBe('c');
    },
  );

  it('tells a component from other S-group types', () => {
    expect(SGroup.isComponentSGroup({ type: 'COM' })).toBe(true);
    expect(SGroup.isComponentSGroup({ type: 'MIX' })).toBe(false);
  });

  it('suggests the highest order plus one for the next component', () => {
    const sgroups = [
      { type: 'COM', ...component(1) },
      { type: 'COM', ...component(3) },
      { type: 'COM', ...component() },
      // The repeat count of another type is not an order.
      { type: 'MUL', data: { mul: 9, componentOrder: 9 } },
    ];

    expect(SGroup.getNextComponentOrder(sgroups)).toBe(4);
  });

  it('suggests nothing when no component has an order', () => {
    expect(SGroup.getNextComponentOrder([])).toBeNull();
    expect(
      SGroup.getNextComponentOrder([{ type: 'COM', ...component() }]),
    ).toBeNull();
  });

  it('suggests nothing when the next order would not fit a Molfile', () => {
    expect(
      SGroup.getNextComponentOrder([{ type: 'COM', ...component(999) }]),
    ).toBeNull();
  });

  it('reads components with and without an order from KET', () => {
    const struct = new KetSerializer().deserialize(ketWithComponents);

    expect(componentsOf(struct)).toEqual(expectedComponents);
  });

  it.each([0, -3, 1000])(
    'loads a KET component with the order %p as a component without an order',
    (componentOrder) => {
      const ket = JSON.parse(ketWithComponents);
      ket.mol0.sgroups[0].componentOrder = componentOrder;

      const struct = new KetSerializer().deserialize(JSON.stringify(ket));

      expect(componentsOf(struct)).toEqual([
        { type: 'COM', atoms: [0, 1], order: null },
        { type: 'COM', atoms: [2, 3], order: null },
      ]);
    },
  );

  it('keeps the atoms and the order of a component in a KET round trip', () => {
    const serializer = new KetSerializer();
    const saved = serializer.serialize(
      serializer.deserialize(ketWithComponents),
    );

    expect(componentsOf(serializer.deserialize(saved))).toEqual(
      expectedComponents,
    );
  });

  it('writes no componentOrder to KET for a component without an order', () => {
    const serializer = new KetSerializer();
    const saved = JSON.parse(
      serializer.serialize(serializer.deserialize(ketWithComponents)),
    );
    const sgroups = Object.keys(saved)
      .filter((key) => key.startsWith('mol'))
      .flatMap((key) => saved[key].sgroups ?? []);

    expect(sgroups).toHaveLength(2);
    expect(
      sgroups.filter((sgroup) => 'componentOrder' in sgroup),
    ).toStrictEqual([expect.objectContaining({ componentOrder: 3 })]);
  });

  it('writes the order to Molfile V2000 in M  SNC, only for a component that has one', () => {
    const struct = new KetSerializer().deserialize(ketWithComponents);
    const molfile = new MolSerializer().serialize(struct);

    expect(molfile.match(/^M {2}STY +\d+ +\d+ COM$/gm)).toHaveLength(2);
    expect(molfile.match(/^M {2}SNC.*$/gm)).toEqual(['M  SNC  1   1   3']);
  });

  it('keeps the atoms and the order of a component in a Molfile V2000 round trip', () => {
    const struct = new KetSerializer().deserialize(ketWithComponents);
    const serializer = new MolSerializer();

    const reloaded = serializer.deserialize(serializer.serialize(struct));

    expect(componentsOf(reloaded)).toEqual(expectedComponents);
  });

  it('reads several component numbers from one M  SNC line', () => {
    const struct = new KetSerializer().deserialize(ketWithComponents);
    const serializer = new MolSerializer();
    // Other programs write one line for all components, after every S-group
    // is declared.
    const molfile = serializer
      .serialize(struct)
      .replace(/^M {2}SNC.*\n/m, '')
      .replace(/^M {2}END/m, 'M  SNC  2   1   7   2   8\nM  END');

    expect(
      componentsOf(serializer.deserialize(molfile)).map(({ order }) => order),
    ).toEqual([7, 8]);
  });
});
