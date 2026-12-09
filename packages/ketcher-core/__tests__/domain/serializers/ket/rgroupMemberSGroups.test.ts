import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

// An R-group with two members, as Indigo writes it: one fragment per member.
const ket = JSON.stringify({
  root: { nodes: [{ $ref: 'rg1' }] },
  rg1: {
    rlogic: { number: 1 },
    type: 'rgroup',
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
  },
});

describe('S-group inside a member of an R-group in KET', () => {
  it('is read with the atoms of its member', () => {
    const struct = new KetSerializer().deserialize(ket);

    expect(struct.rgroups.get(1)?.frags.size).toBe(2);
    expect(struct.sgroups.size).toBe(1);
    const [sgroup] = [...struct.sgroups.values()];
    expect(
      sgroup.atoms.map((atomId) => struct.atoms.get(atomId)?.label),
    ).toEqual(['S', 'N']);
    expect(sgroup.data.fieldValue).toBe('hello');
  });
});
