import { restoreMolfileRGroupCoordinates } from 'application/formatters/restoreMolfileRGroupCoordinates';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const ATOM_TAIL = ' 0  0  0  0  0  0  0  0  0  0  0  0';

type MolfileAtom = [x: number, y: number, label: string];

const atomLine = ([x, y, label]: MolfileAtom) =>
  [x, y, 0].map((value) => value.toFixed(4).padStart(10)).join('') +
  ` ${label.padEnd(3)}${ATOM_TAIL}`;

const ctab = (atoms: MolfileAtom[]) => [
  '$CTAB',
  `${String(atoms.length).padStart(3)}  0  0  0  0  0  0  0  0  0999 V2000`,
  ...atoms.map(atomLine),
  'M  END',
  '$END CTAB',
];

const rgroupFile = (
  root: MolfileAtom[],
  rgroups: Record<number, MolfileAtom[][]>,
) =>
  [
    '$MDL  REV  1',
    '$MOL',
    '$HDR',
    '',
    '',
    '',
    '$END HDR',
    ...ctab(root),
    ...Object.entries(rgroups).flatMap(([rgroupNumber, members]) => [
      '$RGP',
      rgroupNumber.padStart(3),
      ...members.flatMap(ctab),
      '$END RGP',
    ]),
    '$END MOL',
  ].join('\n');

const RING: MolfileAtom[] = [
  [11.1509, -5.3374, 'C'],
  [12.0169, -5.8375, 'N'],
  [12.0169, -6.8375, 'C'],
];
const CHAIN: MolfileAtom[] = [
  [16.426, -5.2874, 'C'],
  [17.292, -5.7875, 'O'],
];
const LABELLED: MolfileAtom[] = [
  [3.5, -2.25, 'C'],
  [4.366, -2.75, 'R#'],
  [5.232, -2.25, 'L'],
];

// What Indigo returns for a file without a core: the same atoms in the same
// order, laid out again from the origin.
const ketFromIndigo = () => ({
  root: { nodes: [{ $ref: 'rg1' }, { $ref: 'rg2' }] },
  rg1: {
    rlogic: { number: 1 },
    type: 'rgroup',
    fragments: [
      {
        atoms: [
          { label: 'C', location: [0, -0.8, 0] },
          { label: 'N', location: [0.866, -0.3, 0] },
          { label: 'C', location: [1.732, -0.8, 0] },
        ],
        bonds: [
          { type: 1, atoms: [0, 1] },
          { type: 1, atoms: [1, 2] },
        ],
      },
      {
        atoms: [
          { label: 'C', location: [2.5, -0.8, 0] },
          { label: 'O', location: [3.5, -0.8, 0] },
        ],
        bonds: [{ type: 1, atoms: [0, 1] }],
      },
    ],
  },
  rg2: {
    rlogic: { number: 2 },
    type: 'rgroup',
    atoms: [
      { label: 'C', location: [0, -2.4, 0] },
      { type: 'rg-label', $refs: ['rg-3'], location: [0.866, -1.9, 0] },
      {
        type: 'atom-list',
        elements: ['N', 'O'],
        location: [1.732, -2.4, 0],
      },
    ],
    bonds: [
      { type: 1, atoms: [0, 1] },
      { type: 1, atoms: [1, 2] },
    ],
  },
});

const MOLFILE = rgroupFile([], { 1: [RING, CHAIN], 2: [LABELLED] });

const locations = (atoms: Array<{ location: number[] }>) =>
  atoms.map((atom) => atom.location);

const expectedLocations = (atoms: MolfileAtom[]) =>
  atoms.map(([x, y]) => [x, y, 0]);

describe('restoreMolfileRGroupCoordinates', () => {
  it('puts the atoms of every member back where the molfile has them', () => {
    const ket = JSON.parse(
      restoreMolfileRGroupCoordinates(JSON.stringify(ketFromIndigo()), MOLFILE),
    );

    expect(locations(ket.rg1.fragments[0].atoms)).toEqual(
      expectedLocations(RING),
    );
    expect(locations(ket.rg1.fragments[1].atoms)).toEqual(
      expectedLocations(CHAIN),
    );
    expect(locations(ket.rg2.atoms)).toEqual(expectedLocations(LABELLED));
  });

  it('changes nothing but the locations', () => {
    const source = ketFromIndigo();
    const ket = JSON.parse(
      restoreMolfileRGroupCoordinates(JSON.stringify(source), MOLFILE),
    );

    expect(ket.rg1.fragments[0].bonds).toEqual(source.rg1.fragments[0].bonds);
    expect(ket.rg2.atoms[1]).toEqual({
      ...source.rg2.atoms[1],
      location: [4.366, -2.75, 0],
    });
    expect(ket.root).toEqual(source.root);
  });

  it('gives the editor the members at the place of the molfile', () => {
    const struct = new KetSerializer().deserialize(
      restoreMolfileRGroupCoordinates(JSON.stringify(ketFromIndigo()), MOLFILE),
    );

    const positions = [...struct.atoms.values()].map((atom) => [
      atom.pp.x,
      atom.pp.y,
    ]);
    // The editor has the y axis down.
    expect(positions).toEqual(
      [...RING, ...CHAIN, ...LABELLED].map(([x, y]) => [x, -y]),
    );
    expect(struct.rgroups.size).toBe(2);
  });

  it('returns the KET as is when Indigo kept the coordinates', () => {
    const source = ketFromIndigo();
    // Indigo returns single precision numbers.
    source.rg1.fragments[0].atoms.forEach((atom, index) => {
      atom.location = [RING[index][0] + 4e-7, RING[index][1] - 4e-7, 0];
    });
    source.rg1.fragments[1].atoms.forEach((atom, index) => {
      atom.location = [CHAIN[index][0], CHAIN[index][1], 0];
    });
    source.rg2.atoms.forEach((atom, index) => {
      atom.location = [LABELLED[index][0], LABELLED[index][1], 0];
    });
    const ket = JSON.stringify(source);

    expect(restoreMolfileRGroupCoordinates(ket, MOLFILE)).toBe(ket);
  });

  it('leaves the atoms outside the R-groups alone', () => {
    const source = {
      ...ketFromIndigo(),
      root: { nodes: [{ $ref: 'mol0' }, { $ref: 'rg1' }, { $ref: 'rg2' }] },
      mol0: { type: 'molecule', atoms: [{ label: 'C', location: [9, 9, 0] }] },
    };
    const ket = JSON.parse(
      restoreMolfileRGroupCoordinates(
        JSON.stringify(source),
        rgroupFile([[1, -1, 'C']], { 1: [RING, CHAIN], 2: [LABELLED] }),
      ),
    );

    expect(locations(ket.mol0.atoms)).toEqual([[9, 9, 0]]);
    expect(locations(ket.rg2.atoms)).toEqual(expectedLocations(LABELLED));
  });

  it.each([
    [
      'a member has another number of atoms',
      rgroupFile([], { 1: [RING, CHAIN.slice(0, 1)], 2: [LABELLED] }),
    ],
    [
      'a member has another element at the same place in the order',
      rgroupFile([], {
        1: [RING, [CHAIN[0], [17.292, -5.7875, 'S']]],
        2: [LABELLED],
      }),
    ],
    [
      'an R-group has another number of members',
      rgroupFile([], { 1: [RING], 2: [LABELLED] }),
    ],
    ['an R-group is missing', rgroupFile([], { 1: [RING, CHAIN] })],
    [
      'an R-group has another number',
      rgroupFile([], { 1: [RING, CHAIN], 5: [LABELLED] }),
    ],
  ])('returns the KET as is when %s', (_case, molfile) => {
    const ket = JSON.stringify(ketFromIndigo());

    expect(restoreMolfileRGroupCoordinates(ket, molfile)).toBe(ket);
  });

  it('returns the KET as is for a molfile without R-groups', () => {
    const ket = JSON.stringify(ketFromIndigo());
    const molfile = ['', '  test', '', ...ctab(RING).slice(1, -1)].join('\n');

    expect(restoreMolfileRGroupCoordinates(ket, molfile)).toBe(ket);
  });

  it('returns the input as is when it is not JSON', () => {
    expect(restoreMolfileRGroupCoordinates('not a KET', MOLFILE)).toBe(
      'not a KET',
    );
  });
});
