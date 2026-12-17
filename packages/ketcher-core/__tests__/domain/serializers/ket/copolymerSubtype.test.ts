import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const ketWithCopolymer = (subtype: string) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [0, 0, 0] },
        { label: 'C', location: [1, 0, 0] },
      ],
      bonds: [{ type: 1, atoms: [0, 1] }],
      sgroups: [{ type: 'COP', atoms: [0, 1], subtype, connectivity: 'HT' }],
    },
  });

describe('Copolymer subtype in KET', () => {
  it.each(['RAN', 'ALT', 'BLO'])('reads %s in lower case', (subtype) => {
    const struct = new KetSerializer().deserialize(ketWithCopolymer(subtype));
    const [sgroup] = [...struct.sgroups.values()];

    expect(sgroup.data.subtype).toBe(subtype.toLowerCase());
  });

  it('writes the subtype in upper case', () => {
    const serializer = new KetSerializer();
    const ket = JSON.parse(
      serializer.serialize(serializer.deserialize(ketWithCopolymer('RAN'))),
    );

    expect(ket.mol0.sgroups[0].subtype).toBe('RAN');
  });
});
