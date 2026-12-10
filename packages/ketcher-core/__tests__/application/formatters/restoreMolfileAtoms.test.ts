import { restoreMolfileAtoms } from 'application/formatters/restoreMolfileAtoms';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const atomLine = (x: string, y: string, symbol: string) =>
  `${x}${y}    0.0000 ${symbol.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`;

// A carbon with an atom "R", an "R#" without a number and an "R#" of R2.
const molfile = [
  '',
  '  test',
  '',
  '  4  3  0  0  0  0  0  0  0  0999 V2000',
  atomLine('    0.0000', '    0.0000', 'C'),
  atomLine('    4.0668', '    2.3479', 'R'),
  atomLine('   -1.0000', '    0.0000', 'R#'),
  atomLine('    0.0000', '    1.0000', 'R#'),
  '  1  2  1  0  0  0  0',
  '  1  3  1  0  0  0  0',
  '  1  4  1  0  0  0  0',
  'M  RGP  1   4   2',
  'M  END',
].join('\n');

const ketFromIndigo = (carbon: object = {}) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [0, 0, 0], ...carbon },
        // Indigo returns 32-bit coordinates
        {
          type: 'rg-label',
          $refs: [],
          location: [4.066800117492676, 2.347899913787842, 0],
        },
        { type: 'rg-label', $refs: [], location: [-1, 0, 0] },
        { type: 'rg-label', $refs: ['rg-2'], location: [0, 1, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1] },
        { type: 1, atoms: [0, 2] },
        { type: 1, atoms: [0, 3] },
      ],
    },
  });

const atomsOf = (ket: string) => [
  ...new KetSerializer().deserialize(ket).atoms.values(),
];

describe('restoreMolfileAtoms', () => {
  it('reads an atom "R" as an atom with the label R', () => {
    const atoms = atomsOf(restoreMolfileAtoms(ketFromIndigo(), molfile));

    expect(atoms[1].label).toBe('R');
    expect(atoms[1].pseudo).toBe('R');
    expect(atoms[1].rglabel).toBeNull();
    expect(atoms[1].pp.x).toBeCloseTo(4.0668);
  });

  it('keeps the R-group labels', () => {
    const atoms = atomsOf(restoreMolfileAtoms(ketFromIndigo(), molfile));

    expect(atoms[2].label).toBe('R#');
    expect(atoms[3].label).toBe('R#');
    expect(atoms[3].rglabel).toBe(2);
  });

  it('removes the implicit hydrogen count that Indigo adds', () => {
    const ket = restoreMolfileAtoms(
      ketFromIndigo({ implicitHCount: 0, explicitValence: 3 }),
      molfile,
    );

    expect(JSON.parse(ket).mol0.atoms[0]).toEqual({
      label: 'C',
      location: [0, 0, 0],
      explicitValence: 3,
    });
    expect(atomsOf(ket)[0].implicitHCount).toBeNull();
  });

  it('restores the atoms of an R-group member', () => {
    const ket = JSON.stringify({
      root: { nodes: [{ $ref: 'rg1' }] },
      rg1: {
        type: 'rgroup',
        rlogic: { number: 1 },
        fragments: [
          {
            atoms: [
              { label: 'C', location: [0, 0, 0], implicitHCount: 2 },
              {
                type: 'rg-label',
                $refs: [],
                location: [4.0668, 2.3479, 0],
              },
            ],
            bonds: [{ type: 1, atoms: [0, 1] }],
          },
        ],
      },
    });

    expect(JSON.parse(restoreMolfileAtoms(ket, molfile)).rg1.fragments).toEqual(
      [
        {
          atoms: [
            { label: 'C', location: [0, 0, 0] },
            { label: 'R', location: [4.0668, 2.3479, 0] },
          ],
          bonds: [{ type: 1, atoms: [0, 1] }],
        },
      ],
    );
  });

  it('returns the same KET when there is nothing to restore', () => {
    const ket = JSON.stringify({
      root: { nodes: [{ $ref: 'mol0' }] },
      mol0: {
        type: 'molecule',
        atoms: [{ type: 'rg-label', $refs: [], location: [-1, 0, 0] }],
      },
    });

    expect(restoreMolfileAtoms(ket, molfile)).toBe(ket);
  });

  it('leaves the KET of a V3000 molfile as it is', () => {
    const ket = ketFromIndigo({ implicitHCount: 0 });
    const v3000 = ['', '  test', '', '  0  0  0     0  0            999 V3000'];

    expect(restoreMolfileAtoms(ket, v3000.join('\n'))).toBe(ket);
  });
});
