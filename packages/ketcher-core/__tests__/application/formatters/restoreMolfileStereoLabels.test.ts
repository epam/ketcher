import { restoreMolfileStereoLabels } from 'application/formatters/restoreMolfileStereoLabels';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const molfile = (chiralFlag: 0 | 1) =>
  [
    '',
    '  test',
    '',
    `  8  8  0  0  ${chiralFlag}  0  0  0  0  0999 V2000`,
  ].join('\n');

// Toluene with a wedge bond from the ring carbon to the methyl group. The ring
// carbon is not a stereocentre, so Indigo returns it without a stereo label.
const ketFromIndigo = (ringCarbonStereoLabel?: string) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        { label: 'C', location: [0, 0, 0], stereoLabel: ringCarbonStereoLabel },
        { label: 'C', location: [0.87, 0.5, 0] },
        { label: 'C', location: [1.73, 0, 0] },
        { label: 'C', location: [1.73, -1, 0] },
        { label: 'C', location: [0.87, -1.5, 0] },
        { label: 'C', location: [0, -1, 0] },
        { label: 'C', location: [-0.87, 0.5, 0] },
        { label: 'C', location: [-1.73, 0, 0] },
      ],
      bonds: [
        { type: 2, atoms: [0, 1] },
        { type: 1, atoms: [1, 2] },
        { type: 2, atoms: [2, 3] },
        { type: 1, atoms: [3, 4] },
        { type: 2, atoms: [4, 5] },
        { type: 1, atoms: [5, 0] },
        { type: 1, atoms: [0, 6], stereo: 1 },
        { type: 1, atoms: [6, 7] },
      ],
    },
  });

const stereoLabels = (ket: string) =>
  JSON.parse(ket).mol0.atoms.map((atom) => atom.stereoLabel);

describe('restoreMolfileStereoLabels', () => {
  it('labels the start of a wedge bond "&1" when the chiral flag is 0', () => {
    const ket = restoreMolfileStereoLabels(ketFromIndigo(), molfile(0));

    expect(stereoLabels(ket)[0]).toBe('&1');
    expect(
      stereoLabels(ket)
        .slice(1)
        .every((label) => !label),
    ).toBe(true);
  });

  it('labels it "abs" when the chiral flag is 1', () => {
    const ket = restoreMolfileStereoLabels(ketFromIndigo(), molfile(1));

    expect(stereoLabels(ket)[0]).toBe('abs');
  });

  it('labels it "abs" when the chiral flag is ignored', () => {
    const ket = restoreMolfileStereoLabels(ketFromIndigo(), molfile(0), true);

    expect(stereoLabels(ket)[0]).toBe('abs');
  });

  it('keeps a label that Indigo has set', () => {
    const ket = restoreMolfileStereoLabels(ketFromIndigo('or2'), molfile(0));

    expect(stereoLabels(ket)[0]).toBe('or2');
  });

  it('gives the fragment its AND Enantiomer flag after reading', () => {
    const withoutLabel = new KetSerializer().deserialize(ketFromIndigo());
    const withLabel = new KetSerializer().deserialize(
      restoreMolfileStereoLabels(ketFromIndigo(), molfile(0)),
    );

    expect(withoutLabel.frags.get(0)?.enhancedStereoFlag).toBeUndefined();
    expect(withLabel.frags.get(0)?.enhancedStereoFlag).toBe('AND');
  });

  it('does not touch the KET of a V3000 molfile', () => {
    const source = ketFromIndigo();
    const v3000 = ['', '  test', '', '  0  0  0     0  0            999 V3000'];

    expect(restoreMolfileStereoLabels(source, v3000.join('\n'))).toBe(source);
  });
});
