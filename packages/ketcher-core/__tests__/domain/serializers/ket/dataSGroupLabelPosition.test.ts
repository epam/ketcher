import { KetSerializer } from 'domain/serializers';
import type { KetSGroupNode } from 'domain/serializers/ket/types';

function readDataSGroup(sgroup: Partial<KetSGroupNode>) {
  const ket = {
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [1, 1, 0] },
        { label: 'C', location: [3, 3, 0] },
      ],
      bonds: [{ type: 1, atoms: [0, 1] }],
      sgroups: [
        {
          type: 'DAT',
          atoms: [0, 1],
          context: 'Fragment',
          fieldName: 'name',
          fieldData: 'value',
          ...sgroup,
        },
      ],
    },
  };
  const struct = new KetSerializer().deserialize(JSON.stringify(ket));
  return [...struct.sgroups.values()][0];
}

describe('label position of a data S-group read from KET', () => {
  it('takes an absolute position as it is, with the y axis turned', () => {
    const sgroup = readDataSGroup({ placement: true, x: 5, y: 7 });

    expect([sgroup.pp?.x, sgroup.pp?.y]).toEqual([5, -7]);
  });

  it('counts a relative position from the centre of the atoms', () => {
    const sgroup = readDataSGroup({ placement: false, x: 1, y: 1 });

    expect([sgroup.pp?.x, sgroup.pp?.y]).toEqual([3, -3]);
  });

  it('leaves the position to the renderer when the KET has none', () => {
    expect(readDataSGroup({ placement: true }).pp).toBeNull();
  });

  it('reads 0, 0 as no position', () => {
    expect(readDataSGroup({ placement: true, x: 0, y: 0 }).pp).toBeNull();
  });
});
