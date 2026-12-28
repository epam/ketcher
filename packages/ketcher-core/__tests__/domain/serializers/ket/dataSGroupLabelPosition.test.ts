import { KetSerializer } from 'domain/serializers';
import { Vec2 } from 'domain/entities/vec2';
import type { KetSGroupNode } from 'domain/serializers/ket/types';

function readStruct(sgroup: Partial<KetSGroupNode>) {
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
  return new KetSerializer().deserialize(JSON.stringify(ket));
}

function readDataSGroup(sgroup: Partial<KetSGroupNode>) {
  return [...readStruct(sgroup).sgroups.values()][0];
}

// Reads the KET, lets the caller change the S-group, and returns the S-group
// of the KET that is written back.
function writeDataSGroup(
  sgroup: Partial<KetSGroupNode>,
  change?: (pp: Vec2 | null) => Vec2 | null,
) {
  const struct = readStruct(sgroup);
  const dataSGroup = [...struct.sgroups.values()][0];
  if (change) {
    dataSGroup.pp = change(dataSGroup.pp);
  }
  const written = JSON.parse(new KetSerializer().serialize(struct));
  return written.mol0.sgroups[0] as KetSGroupNode;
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

describe('label position of a data S-group written to KET', () => {
  it('writes an absolute position back as it was read', () => {
    const written = writeDataSGroup({ placement: true, x: 5, y: 7 });

    expect([written.x, written.y]).toEqual([5, 7]);
  });

  it('writes a relative position back as it was read', () => {
    const written = writeDataSGroup({ placement: false, x: 1, y: 1 });

    expect([written.x, written.y]).toEqual([1, 1]);
  });

  // One to the right and half down on the canvas. KET has the y axis up.
  const moveLabel = (pp: Vec2 | null) => (pp ? pp.add(new Vec2(1, 0.5)) : pp);

  it('follows a moved absolute label', () => {
    const written = writeDataSGroup({ placement: true, x: 5, y: 7 }, moveLabel);

    expect([written.x, written.y]).toEqual([6, 6.5]);
  });

  it('follows a moved relative label', () => {
    const written = writeDataSGroup(
      { placement: false, x: 1, y: 1 },
      moveLabel,
    );

    expect([written.x, written.y]).toEqual([2, 0.5]);
  });

  it('writes no position for a label that has none', () => {
    const written = writeDataSGroup({ placement: true });

    expect(written.x).toBeUndefined();
    expect(written.y).toBeUndefined();
  });
});
