import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const ketWithRGroup = (rgroup: object) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'rg1' }] },
    rg1: { rlogic: { number: 1 }, type: 'rgroup', ...rgroup },
  });

const twoMembers = ketWithRGroup({
  fragments: [
    {
      atoms: [
        { label: 'C', location: [3, -3, 0], attachmentPoints: 1 },
        { label: 'O', location: [4, -3, 0] },
      ],
      bonds: [{ type: 1, atoms: [0, 1] }],
    },
    {
      atoms: [
        { label: 'C', location: [6, -3, 0], attachmentPoints: 1 },
        { label: 'S', location: [7, -3, 0] },
        { label: 'N', location: [8, -3, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1] },
        { type: 1, atoms: [1, 2] },
      ],
      sgroups: [
        { type: 'DAT', atoms: [1, 2], fieldName: 'note', fieldData: 'hello' },
      ],
    },
  ],
});

describe('R-group members in KET', () => {
  it('reads an S-group of a member with the atom numbers of that member', () => {
    const struct = new KetSerializer().deserialize(twoMembers);

    expect(struct.rgroups.get(1)?.frags.size).toBe(2);
    expect(struct.sgroups.size).toBe(1);
    const [sgroup] = [...struct.sgroups.values()];
    expect(
      sgroup.atoms.map((atomId) => struct.atoms.get(atomId)?.label),
    ).toEqual(['S', 'N']);
  });

  it('writes every member as its own fragment', () => {
    const serializer = new KetSerializer();
    const ket = JSON.parse(
      serializer.serialize(serializer.deserialize(twoMembers)),
    );

    expect(ket.rg1.atoms).toBeUndefined();
    expect(
      ket.rg1.fragments.map((fragment) =>
        fragment.atoms.map((atom) => atom.label),
      ),
    ).toEqual([
      ['C', 'O'],
      ['C', 'S', 'N'],
    ]);
    expect(
      ket.rg1.fragments.map((fragment) =>
        fragment.bonds.map((bond) => bond.atoms),
      ),
    ).toEqual([
      [[0, 1]],
      [
        [0, 1],
        [1, 2],
      ],
    ]);
    expect(ket.rg1.fragments[0].atoms[0].attachmentPoints).toBe(1);
    expect(ket.rg1.fragments[1].atoms[0].attachmentPoints).toBe(1);
    expect(ket.rg1.fragments[0].sgroups).toBeUndefined();
    expect(ket.rg1.fragments[1].sgroups).toMatchObject([
      { type: 'DAT', atoms: [1, 2], fieldName: 'note', fieldData: 'hello' },
    ]);
    expect(ket.rg1.fragments[0].type).toBeUndefined();
  });

  it('keeps an R-group with one member as a plain structure', () => {
    const serializer = new KetSerializer();
    const oneMember = ketWithRGroup({
      atoms: [
        { label: 'C', location: [3, -3, 0], attachmentPoints: 1 },
        { label: 'O', location: [4, -3, 0] },
      ],
      bonds: [{ type: 1, atoms: [0, 1] }],
    });

    const ket = JSON.parse(
      serializer.serialize(serializer.deserialize(oneMember)),
    );

    expect(ket.rg1.fragments).toBeUndefined();
    expect(ket.rg1.atoms.map((atom) => atom.label)).toEqual(['C', 'O']);
  });
});
