import { restoreMolfileDataSGroupPositions } from 'application/formatters/restoreMolfileDataSGroupPositions';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const ketFromIndigo = (...sgroups: object[]) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [1, 2, 0] },
        { label: 'C', location: [2, 2, 0] },
      ],
      bonds: [{ type: 1, atoms: [0, 1] }],
      sgroups,
    },
  });

const dataSGroup = (position: object) => ({
  type: 'DAT',
  atoms: [0, 1],
  fieldName: 'name',
  fieldData: 'value',
  ...position,
});

const labelPositions = (ket: string) => {
  const struct = new KetSerializer().deserialize(ket);
  restoreMolfileDataSGroupPositions(struct, ket);
  return [...struct.sgroups.values()].map((sgroup) => sgroup.pp);
};

describe('restoreMolfileDataSGroupPositions', () => {
  it('takes the position Indigo gives, with the y axis turned down', () => {
    const [position] = labelPositions(
      ketFromIndigo(dataSGroup({ x: 5, y: 3 })),
    );

    expect(position?.x).toBe(5);
    expect(position?.y).toBe(-3);
  });

  it('counts a relative position of the molfile from the centre of the atoms', () => {
    // The molfile has 0.5, 0.25. Indigo counts it from the first atom and
    // gives it from the centre, which is 0.5 to the right of that atom.
    const [position] = labelPositions(
      ketFromIndigo(dataSGroup({ x: 0, y: 0.25, placement: false })),
    );

    expect(position?.x).toBe(2);
    expect(position?.y).toBe(-2.25);
  });

  it('leaves the position to be calculated when Indigo gives 0, 0', () => {
    const [position] = labelPositions(
      ketFromIndigo(dataSGroup({ x: 0, y: 0, display: true })),
    );

    expect(position).toBeNull();
  });

  it('pairs each S-group with its own entry in the KET', () => {
    const positions = labelPositions(
      ketFromIndigo({ type: 'GEN', atoms: [0, 1] }, dataSGroup({ x: 5, y: 3 })),
    );

    expect(positions[0]).toBeNull();
    expect(positions[1]?.x).toBe(5);
  });

  it('changes nothing when an S-group of the KET was dropped on reading', () => {
    const ket = ketFromIndigo(
      { type: 'GEN', atoms: [7] },
      dataSGroup({ x: 5, y: 3 }),
    );

    expect(labelPositions(ket)).toEqual([null]);
  });
});
