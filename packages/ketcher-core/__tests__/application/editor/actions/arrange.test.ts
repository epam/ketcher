import { type Arrangement, fromArrangement } from 'application/editor/actions';
import { Render, ReStruct } from 'application/render';
import type { RenderOptions } from 'application/render/render.types';
import { Atom, Bond, SGroup, Struct, Vec2 } from 'domain/entities';

/** Molecules of two atoms: where they begin, and their width. */
function createRestruct(molecules: Array<[number, number, number]>): ReStruct {
  const struct = new Struct();
  molecules.forEach(([x, y, width]) => {
    const [begin, end] = [x, x + width].map((atomX) =>
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(atomX, y) })),
    );
    struct.bonds.add(new Bond({ begin, end, type: Bond.PATTERN.TYPE.SINGLE }));
  });
  struct.initHalfBonds();
  struct.initNeighbors();
  struct.markFragments();
  const options = { scale: 40, width: 100, height: 100 };
  const render = new Render(
    document as unknown as HTMLElement,
    options as unknown as RenderOptions,
  );
  return new ReStruct(struct, render);
}

const getPositions = (restruct: ReStruct, axis: 'x' | 'y') =>
  [...restruct.molecule.atoms.values()].map(({ pp }) => pp[axis]);

describe('fromArrangement', () => {
  const molecules: Array<[number, number, number]> = [
    [0, 0, 1],
    [2, 3, 2],
    [9, 1, 1],
  ];
  // One atom of a molecule stands for all of it.
  const selection = { atoms: [0, 2, 3, 5] };
  const cases: Array<[Arrangement, 'x' | 'y', number[]]> = [
    ['left', 'x', [0, 1, 0, 2, 0, 1]],
    ['center', 'x', [4.5, 5.5, 4, 6, 4.5, 5.5]],
    ['right', 'x', [9, 10, 8, 10, 9, 10]],
    ['top', 'y', [0, 0, 0, 0, 0, 0]],
    ['middle', 'y', [1.5, 1.5, 1.5, 1.5, 1.5, 1.5]],
    ['bottom', 'y', [3, 3, 3, 3, 3, 3]],
    ['across', 'x', [0, 1, 4, 6, 9, 10]],
    ['down', 'y', [0, 0, 3, 3, 1.5, 1.5]],
  ];

  it.each(cases)('puts whole molecules in line: %s', (how, axis, expected) => {
    const restruct = createRestruct(molecules);
    const other = axis === 'x' ? 'y' : 'x';
    const before = [
      getPositions(restruct, axis),
      getPositions(restruct, other),
    ];
    const undo = fromArrangement(restruct, selection, how);
    expect(getPositions(restruct, axis)).toEqual(expected);
    expect(getPositions(restruct, other)).toEqual(before[1]);
    undo.perform(restruct);
    expect(getPositions(restruct, axis)).toEqual(before[0]);
  });

  it('moves the ions and labels of one S-group together', () => {
    const restruct = createRestruct(molecules);
    const { molecule } = restruct;
    const group = new SGroup(SGroup.TYPES.DAT);
    group.id = molecule.sgroups.add(group);
    group.pp = new Vec2(5, 5);
    Object.assign(group.data, { attached: false, absolute: false });
    [0, 2].forEach((id) => molecule.atomAddToSGroup(group.id, id));
    const undo = fromArrangement(restruct, { atoms: [0, 2, 4] }, 'right');
    expect(getPositions(restruct, 'x')).toEqual([6, 7, 8, 10, 9, 10]);
    expect(group.pp.x).toBe(11);
    undo.perform(restruct);
    expect(getPositions(restruct, 'x')).toEqual([0, 1, 2, 4, 9, 10]);
    expect(group.pp.x).toBe(5);
  });

  it('goes by what is seen of a collapsed group', () => {
    const restruct = createRestruct(molecules);
    const { molecule } = restruct;
    const group = new SGroup(SGroup.TYPES.SUP);
    group.id = molecule.sgroups.add(group);
    group.setAttr('expanded', false);
    [2, 3].forEach((id) => molecule.atomAddToSGroup(group.id, id));
    const { position } = group.getContractedPosition(molecule);
    fromArrangement(restruct, { atoms: [0, 2] }, 'left');
    expect(getPositions(restruct, 'x')[2]).toBeCloseTo(2 - position.x);
  });

  it('needs three things for even distances', () => {
    const restruct = createRestruct(molecules);
    const before = getPositions(restruct, 'x');
    fromArrangement(restruct, { atoms: [0, 2] }, 'across');
    expect(getPositions(restruct, 'x')).toEqual(before);
  });
});
