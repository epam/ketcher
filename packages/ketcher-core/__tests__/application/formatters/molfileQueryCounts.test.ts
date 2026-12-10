import {
  keepMolfileQueryCounts,
  restoreMolfileQueryCounts,
} from 'application/formatters/molfileQueryCounts';

const ATOM_COUNT = 4;

const atomLine = (x: number) =>
  `${x.toFixed(4).padStart(10)}    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0`;

const molfile = (propertyLines: string[], version = 'V2000') =>
  [
    '',
    '  test',
    '',
    `  ${ATOM_COUNT}  0  0  0  0  0  0  0  0  0999 ${version}`,
    ...Array.from({ length: ATOM_COUNT }, (_, index) => atomLine(index + 1)),
    ...propertyLines,
    'M  END',
    '',
  ].join('\n');

type Counts = { ringBondCount?: number; substitutionCount?: number };

const atom = (x: number, counts: Counts = {}) => ({
  label: 'C',
  // Indigo returns 32-bit numbers.
  location: [Math.fround(x + 0.00004), 0, 0],
  ...counts,
});

const ketOf = (...fragments: Array<Array<ReturnType<typeof atom>>>) =>
  JSON.stringify({
    root: { nodes: fragments.map((_, index) => ({ $ref: `mol${index}` })) },
    ...Object.fromEntries(
      fragments.map((atoms, index) => [
        `mol${index}`,
        { type: 'molecule', atoms },
      ]),
    ),
  });

const countsByPosition = (ket: string, name: keyof Counts) => {
  const parsedKet = JSON.parse(ket);
  return parsedKet.root.nodes
    .flatMap((node) => parsedKet[node.$ref].atoms)
    .sort((first, second) => first.location[0] - second.location[0])
    .map((ketAtom) => ketAtom[name]);
};

describe('restoreMolfileQueryCounts', () => {
  it('sets the ring bond counts above 4 that Indigo does not read', () => {
    const source = molfile(['M  RBC  4   1   4   2   5   3   7   4   9']);
    const ket = ketOf([
      atom(1, { ringBondCount: 4 }),
      atom(2),
      atom(3),
      atom(4),
    ]);

    const restored = restoreMolfileQueryCounts(ket, source);

    expect(countsByPosition(restored, 'ringBondCount')).toEqual([4, 5, 7, 9]);
  });

  it('reads the ring bond counts of several lines', () => {
    const source = molfile([
      'M  RBC  2   1  -2   2   6',
      'M  RBC  2   3   8   4   9',
    ]);
    const ket = ketOf([
      atom(1, { ringBondCount: -2 }),
      atom(2),
      atom(3),
      atom(4),
    ]);

    const restored = restoreMolfileQueryCounts(ket, source);

    expect(countsByPosition(restored, 'ringBondCount')).toEqual([-2, 6, 8, 9]);
  });

  it('sets the substitution counts from 6 that Indigo reads as 0', () => {
    const source = molfile(['M  SUB  4   1   5   2   6   3   8   4  -1']);
    const ket = ketOf([
      atom(1, { substitutionCount: 5 }),
      atom(2, { substitutionCount: 0 }),
      atom(3, { substitutionCount: 0 }),
      atom(4, { substitutionCount: -1 }),
    ]);

    const restored = restoreMolfileQueryCounts(ket, source);

    expect(countsByPosition(restored, 'substitutionCount')).toEqual([
      5, 6, 8, -1,
    ]);
  });

  it('finds an atom by its position when the fragments change the order', () => {
    const source = molfile(['M  RBC  2   2   6   3   7']);
    const ket = ketOf([atom(1), atom(3)], [atom(2), atom(4)]);

    const restored = restoreMolfileQueryCounts(ket, source);

    expect(countsByPosition(restored, 'ringBondCount')).toEqual([
      undefined,
      6,
      7,
      undefined,
    ]);
  });

  it('keeps a value that Indigo has read', () => {
    const source = molfile(['M  RBC  1   1   7', 'M  SUB  1   1   7']);
    const ket = ketOf([
      atom(1, { ringBondCount: 4, substitutionCount: 6 }),
      atom(2),
      atom(3),
      atom(4),
    ]);

    expect(restoreMolfileQueryCounts(ket, source)).toBe(ket);
  });

  it('leaves the atom when two atoms are at the position', () => {
    const source = molfile(['M  RBC  1   1   7']);
    const ket = ketOf([atom(1), atom(1), atom(3), atom(4)]);

    expect(restoreMolfileQueryCounts(ket, source)).toBe(ket);
  });

  it('returns the KET as is for values out of range and other files', () => {
    const ket = ketOf([atom(1), atom(2), atom(3), atom(4)]);

    expect(
      restoreMolfileQueryCounts(ket, molfile(['M  RBC  2   1  12   9   7'])),
    ).toBe(ket);
    expect(
      restoreMolfileQueryCounts(ket, molfile(['M  RBC  1   1   7'], 'V3000')),
    ).toBe(ket);
    expect(restoreMolfileQueryCounts(ket, molfile([]))).toBe(ket);
    expect(
      restoreMolfileQueryCounts('not a KET', molfile(['M  RBC  1   1   7'])),
    ).toBe('not a KET');
  });
});

describe('keepMolfileQueryCounts', () => {
  it('writes the ring bond counts that Indigo has saved as 4', () => {
    const saved = molfile(['M  RBC  4   1   4   2   4   3   4   4   3']);
    const ket = ketOf([
      atom(1, { ringBondCount: 4 }),
      atom(2, { ringBondCount: 5 }),
      atom(3, { ringBondCount: 9 }),
      atom(4, { ringBondCount: 3 }),
    ]);

    expect(keepMolfileQueryCounts(saved, ket)).toBe(
      molfile(['M  RBC  4   1   4   2   5   3   9   4   3']),
    );
  });

  it('writes the substitution counts that Indigo has saved as 6', () => {
    const saved = molfile([
      'M  SUB  2   1  -2   2   6',
      'M  SUB  2   3   6   4   6',
    ]);
    const ket = ketOf(
      [atom(1, { substitutionCount: -2 }), atom(3, { substitutionCount: 7 })],
      [atom(2, { substitutionCount: 6 }), atom(4, { substitutionCount: 9 })],
    );

    expect(keepMolfileQueryCounts(saved, ket)).toBe(
      molfile(['M  SUB  2   1  -2   2   6', 'M  SUB  2   3   7   4   9']),
    );
  });

  it('returns the molfile as is when no value is above the limit', () => {
    const saved = molfile(['M  RBC  2   1   4   2   3', 'M  SUB  1   3   6']);
    const ket = ketOf([
      atom(1, { ringBondCount: 4 }),
      atom(2, { ringBondCount: 3 }),
      atom(3, { substitutionCount: 6 }),
      atom(4),
    ]);

    expect(keepMolfileQueryCounts(saved, ket)).toBe(saved);
  });

  it('returns a V3000 molfile as is', () => {
    const saved = molfile(['M  RBC  1   1   4'], 'V3000');
    const ket = ketOf([
      atom(1, { ringBondCount: 7 }),
      atom(2),
      atom(3),
      atom(4),
    ]);

    expect(keepMolfileQueryCounts(saved, ket)).toBe(saved);
  });
});
