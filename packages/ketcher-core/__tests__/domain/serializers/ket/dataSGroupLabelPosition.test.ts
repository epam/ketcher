import { Vec2 } from 'domain/entities/vec2';
import { dataSGroupLabelPositionFromKet } from 'domain/serializers/ket/dataSGroupLabelPosition';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

// Atoms at (1, 2), (2, 2) and (6, 5), y axis up. The centre is at (3, 3).
const ketWithDataSGroup = (sgroup: object) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [1, 2, 0] },
        { label: 'C', location: [2, 2, 0] },
        { label: 'C', location: [6, 5, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1] },
        { type: 1, atoms: [1, 2] },
      ],
      sgroups: [
        {
          type: 'DAT',
          atoms: [1, 0, 2],
          fieldName: 'name',
          fieldData: 'value',
          ...sgroup,
        },
      ],
    },
  });

const structWithLabelAt = (sgroup: object, position: Vec2 | null) => {
  const struct = new KetSerializer().deserialize(ketWithDataSGroup(sgroup));
  const dataSGroup = [...struct.sgroups.values()][0];
  dataSGroup.pp = position;
  return struct;
};

const writtenSGroup = (
  sgroup: object,
  position: Vec2 | null,
  serializer = new KetSerializer({ dataSGroupLabelPositions: true }),
) =>
  JSON.parse(serializer.serialize(structWithLabelAt(sgroup, position))).mol0
    .sgroups[0];

describe('Label position of a data S-group in the KET for Indigo', () => {
  it('is not written to a KET that is saved', () => {
    const sgroup = writtenSGroup({}, new Vec2(5, -3), new KetSerializer());

    expect(sgroup).not.toHaveProperty('x');
    expect(sgroup).not.toHaveProperty('y');
  });

  it('writes an absolute position with the y axis turned up', () => {
    const sgroup = writtenSGroup({}, new Vec2(5, -3));

    expect(sgroup.x).toBe(5);
    expect(sgroup.y).toBe(3);
  });

  it('writes a relative position so that Indigo counts it from the centre of the atoms', () => {
    // The label is 1 right of the centre and 2 below it. Indigo adds the way
    // from the first atom (2, 2) to the centre (3, 3), so it is taken off.
    const sgroup = writtenSGroup({ placement: false }, new Vec2(4, -1));

    expect(sgroup.placement).toBe(false);
    expect(sgroup.x).toBe(0);
    expect(sgroup.y).toBe(-3);
  });

  it('writes no position before the label was placed', () => {
    const sgroup = writtenSGroup({}, null);

    expect(sgroup).not.toHaveProperty('x');
    expect(sgroup).not.toHaveProperty('y');
  });

  it.each([{}, { placement: false }])(
    'reads back the position it wrote (%o)',
    (placement) => {
      const struct = structWithLabelAt(placement, new Vec2(4.5, -1.25));
      const [sgroup] = [...struct.sgroups.values()];
      const { x, y } = writtenSGroup(placement, new Vec2(4.5, -1.25));

      const position = dataSGroupLabelPositionFromKet(
        struct,
        sgroup,
        x,
        y,
        sgroup.data.absolute,
      );

      expect(position.x).toBeCloseTo(4.5);
      expect(position.y).toBeCloseTo(-1.25);
    },
  );
});
