import { restoreMolfileCoordinates } from 'application/formatters/restoreMolfileCoordinates';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const molfile = (version: 'V2000' | 'V3000' = 'V2000') =>
  ['', '  test', '', `  2  1  0  0  0  0  0  0  0  0999 ${version}`].join('\n');

// Indigo keeps a coordinate as a single-precision number.
const fromIndigo = (value: number) => Math.fround(value);

const ketFromIndigo = (locations: number[][], sgroups: object[] = []) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }, { $ref: 'rg1' }] },
    mol0: {
      type: 'molecule',
      atoms: locations.map((location) => ({ label: 'C', location })),
      bonds: [{ type: 1, atoms: [0, 1] }],
      sgroups,
    },
    rg1: {
      type: 'rgroup',
      rlogic: { number: 1 },
      fragments: [
        { atoms: [{ label: 'N', location: locations[0] }], bonds: [] },
      ],
    },
  });

const locations = (ket: string) =>
  JSON.parse(ket).mol0.atoms.map((atom) => atom.location);

describe('restoreMolfileCoordinates', () => {
  it('puts back the coordinates of the file', () => {
    const source = ketFromIndigo([
      [fromIndigo(5.9038), fromIndigo(-6.6574), 0],
      [fromIndigo(17.8607), fromIndigo(-11.1351), 0],
    ]);
    expect(String(locations(source)[0][0])).toBe('5.903800010681152');

    const ket = restoreMolfileCoordinates(source, molfile());

    expect(locations(ket)).toEqual([
      [5.9038, -6.6574, 0],
      [17.8607, -11.1351, 0],
    ]);
  });

  it('puts them back in the members of an R-group', () => {
    const ket = restoreMolfileCoordinates(
      ketFromIndigo([
        [fromIndigo(5.9038), fromIndigo(-6.6574), 0],
        [1, 1, 0],
      ]),
      molfile(),
    );

    expect(JSON.parse(ket).rg1.fragments[0].atoms[0].location).toEqual([
      5.9038, -6.6574, 0,
    ]);
  });

  it('keeps a coordinate that is not a number of the file', () => {
    // Indigo calculates such values, for example when it lays out a member of
    // an R-group, and a file can have more than four decimals.
    const calculated = [1.5000001192092896, fromIndigo(0.932051), 0];
    const precise = [fromIndigo(1.23456), fromIndigo(-0.00004), 0];
    const source = ketFromIndigo([calculated, precise]);

    expect(restoreMolfileCoordinates(source, molfile())).toBe(source);
  });

  it('puts back the position of a data S-group label', () => {
    const ket = restoreMolfileCoordinates(
      ketFromIndigo(
        [
          [1, 2, 0],
          [2, 2, 0],
        ],
        [
          {
            type: 'DAT',
            atoms: [0, 1],
            x: fromIndigo(18.0732),
            y: fromIndigo(-9.175),
          },
        ],
      ),
      molfile(),
    );

    const [sgroup] = JSON.parse(ket).mol0.sgroups;
    expect([sgroup.x, sgroup.y]).toEqual([18.0732, -9.175]);
  });

  it('gives the atoms the positions of the file after reading', () => {
    const source = ketFromIndigo([
      [fromIndigo(5.9038), fromIndigo(-6.6574), 0],
      [fromIndigo(6.9038), fromIndigo(-6.6574), 0],
    ]);

    const struct = new KetSerializer().deserialize(
      restoreMolfileCoordinates(source, molfile()),
    );

    const first = struct.atoms.get(0)?.pp;
    expect([first?.x, first?.y]).toEqual([5.9038, 6.6574]);
    expect([struct.atoms.get(1)?.pp.x]).toEqual([6.9038]);
  });

  it('does not touch the KET of a V3000 molfile', () => {
    const source = ketFromIndigo([
      [fromIndigo(5.9038), fromIndigo(-6.6574), 0],
      [1, 1, 0],
    ]);

    expect(restoreMolfileCoordinates(source, molfile('V3000'))).toBe(source);
  });

  it('returns a text that is not KET as it is', () => {
    expect(restoreMolfileCoordinates('not a KET', molfile())).toBe('not a KET');
  });
});
