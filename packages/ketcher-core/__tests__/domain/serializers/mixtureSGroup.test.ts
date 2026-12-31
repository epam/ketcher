import { SGroup, type Struct } from 'domain/entities';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

// Ethane and methanol as two separate structures. The ordered mixture (FOR)
// holds both, the unordered mixture (MIX) holds only methanol.
const ketWithMixtures = JSON.stringify({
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
      { type: 'FOR', atoms: [0, 1, 2, 3] },
      { type: 'MIX', atoms: [2, 3] },
    ],
  },
});

const mixturesOf = (struct: Struct) =>
  [...struct.sgroups.values()]
    .map((sgroup) => ({
      type: sgroup.type,
      atoms: [...sgroup.atoms].sort((a, b) => a - b),
    }))
    .sort((a, b) => a.type.localeCompare(b.type));

const expectedMixtures = [
  { type: 'FOR', atoms: [0, 1, 2, 3] },
  { type: 'MIX', atoms: [2, 3] },
];

describe('mixture S-groups', () => {
  it('names the abbreviation of each kind of mixture', () => {
    expect(SGroup.getMixtureAbbreviation({ type: 'FOR' })).toBe('f');
    expect(SGroup.getMixtureAbbreviation({ type: 'MIX' })).toBe('mix');
    expect(SGroup.getMixtureAbbreviation({ type: 'SRU' })).toBeNull();
    expect(SGroup.isMixtureSGroup({ type: 'FOR' })).toBe(true);
    expect(SGroup.isMixtureSGroup({ type: 'COP' })).toBe(false);
  });

  it('reads ordered and unordered mixtures from KET', () => {
    const struct = new KetSerializer().deserialize(ketWithMixtures);

    expect(mixturesOf(struct)).toEqual(expectedMixtures);
  });

  it('keeps the kind and the atoms of a mixture in a KET round trip', () => {
    const serializer = new KetSerializer();
    const saved = serializer.serialize(serializer.deserialize(ketWithMixtures));

    expect(mixturesOf(serializer.deserialize(saved))).toEqual(expectedMixtures);
  });
});
