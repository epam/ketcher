import {
  Atom,
  Bond,
  getChainWeight,
  getPolymerChains,
  getUnitCount,
  SGroup,
  Struct,
  Vec2,
} from 'domain/entities';

const C = 12.011;
const H = 1.00794;
const O = 15.999;

/** A chain of these atoms, with a unit around some of them. */
function createPolymer(
  labels: string[],
  units: Array<[atoms: number[], label: string]>,
): Struct {
  const struct = new Struct();
  labels.forEach((label, i) => {
    struct.atoms.add(new Atom({ label, pp: new Vec2(i, (i % 2) * 0.5) }));
    if (i > 0) {
      struct.bonds.add(
        new Bond({ begin: i - 1, end: i, type: Bond.PATTERN.TYPE.SINGLE }),
      );
    }
  });
  units.forEach(([atoms, label]) => {
    const sgroup = new SGroup(SGroup.TYPES.SRU);
    sgroup.data.subscript = label;
    sgroup.id = struct.sgroups.add(sgroup);
    atoms.forEach((atomId) => struct.atomAddToSGroup(sgroup.id, atomId));
    struct.sGroupForest.insert(sgroup);
  });
  struct.initHalfBonds();
  struct.initNeighbors();
  return struct;
}

describe('polymer chains', () => {
  it('weighs end groups and units', () => {
    const struct = createPolymer(
      ['C', 'O', 'C', 'C', 'O', 'C'],
      [[[2, 3, 4], 'n']],
    );
    const [chain] = getPolymerChains(struct);
    expect(chain.ends.formula).toBe('C2 H6 O');
    expect(chain.units[0]).toMatchObject({ formula: 'C2 H4 O', label: 'n' });
    expect(chain.isOpen || chain.isUnknown).toBe(false);

    const weight = 2 * C + 6 * H + O + 45 * (2 * C + 4 * H + O);
    expect(getChainWeight(chain, [45])).toBeCloseTo(weight, 6);
    expect(getUnitCount(chain, weight)).toBeCloseTo(45, 6);
    expect(getUnitCount(chain, 1)).toBeNull();
  });

  it('weighs blocks, and nothing for open ends', () => {
    const struct = createPolymer(
      ['*', 'C', 'C', 'O', 'C', '*'],
      [
        [[1, 2], 'n'],
        [[3, 4], 'm'],
      ],
    );
    const [chain] = getPolymerChains(struct);
    expect(chain.isOpen).toBe(true);
    expect(chain.ends).toEqual({ formula: '', weight: 0 });
    expect(chain.units.map(({ label }) => label)).toEqual(['n', 'm']);
    expect(getChainWeight(chain, [3, 5])).toBeCloseTo(
      3 * (2 * C + 4 * H) + 5 * (C + 2 * H + O),
      6,
    );
    expect(getUnitCount(chain, 100)).toBeNull();
  });

  it('weighs a unit in a unit by both numbers', () => {
    const struct = createPolymer(
      ['C', 'C', 'O', 'C', 'C'],
      [
        [[2, 3], 'm'],
        [[1, 2, 3], 'n'],
      ],
    );
    const [chain] = getPolymerChains(struct);
    expect(chain.units.map(({ label }) => label)).toEqual(['n', 'm']);
    expect(getChainWeight(chain, [4, 7])).toBeCloseTo(
      2 * C + 6 * H + 4 * (C + 2 * H + 7 * (C + 2 * H + O)),
      6,
    );
  });

  it('weighs ions in the brackets with the chain', () => {
    const struct = createPolymer(['C', 'C', 'O', 'C'], []);
    Object.assign(struct.atoms.get(2)!, { charge: -1 });
    struct.bonds.delete(2);
    Object.assign(struct.atoms.get(3)!, { label: 'Na', charge: 1 });
    const sgroup = new SGroup(SGroup.TYPES.SRU);
    sgroup.id = struct.sgroups.add(sgroup);
    [1, 2, 3].forEach((id) => struct.atomAddToSGroup(sgroup.id, id));
    struct.initNeighbors();
    const chains = getPolymerChains(struct);
    expect(chains).toHaveLength(1);
    expect(chains[0].units[0].formula).toContain('Na');
    expect(chains[0].units[0].formula).toContain('O');
  });

  it('weighs the whole chain that a part is selected of', () => {
    const struct = createPolymer(['C', 'O', 'C', 'C'], [[[1, 2], 'n']]);
    const other = struct.atoms.add(new Atom({ label: 'C' }));
    expect(getPolymerChains(struct, [1])).toEqual(getPolymerChains(struct));
    expect(getPolymerChains(struct, [other])).toEqual([]);
  });

  it('gives nothing without units, and says when an atom has no weight', () => {
    expect(getPolymerChains(createPolymer(['C', 'C'], []))).toEqual([]);
    const struct = createPolymer(['C', 'A', 'C', 'C'], [[[1, 2], 'n']]);
    expect(getPolymerChains(struct)[0].isUnknown).toBe(true);
  });
});
