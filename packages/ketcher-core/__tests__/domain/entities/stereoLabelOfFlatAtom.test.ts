import { KetSerializer } from 'domain/serializers';

type KetAtom = { label: string; location: number[]; stereoLabel?: string };

// A centre atom with three neighbours, a wedge to the first of them and a
// bond of the given type to the second.
const ketWithWedge = (centre: KetAtom, secondBondType: number) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [
        centre,
        { label: 'C', location: [0, 1, 0] },
        { label: 'C', location: [0.87, -0.5, 0] },
        { label: 'N', location: [-0.87, -0.5, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1], stereo: 1 },
        { type: secondBondType, atoms: [0, 2] },
        { type: 1, atoms: [0, 3] },
      ],
    },
  });

const stereoLabelOfCentre = (ket: string) =>
  new KetSerializer().deserialize(ket).atoms.get(0)?.stereoLabel;

describe('default stereo label of an atom with a wedge', () => {
  it('is set on an atom with single bonds only', () => {
    const ket = ketWithWedge({ label: 'C', location: [0, 0, 0] }, 1);

    expect(stereoLabelOfCentre(ket)).toBe('abs');
  });

  it.each([
    ['double', 2],
    ['triple', 3],
    ['aromatic', 4],
  ])('is not set on a carbon with a %s bond', (_name, bondType) => {
    const ket = ketWithWedge({ label: 'C', location: [0, 0, 0] }, bondType);

    expect(stereoLabelOfCentre(ket)).toBeFalsy();
  });

  it('is set on a sulfur with a double bond', () => {
    const ket = ketWithWedge({ label: 'S', location: [0, 0, 0] }, 2);

    expect(stereoLabelOfCentre(ket)).toBe('abs');
  });

  it('keeps the label that a carbon with a double bond already has', () => {
    const ket = ketWithWedge(
      { label: 'C', location: [0, 0, 0], stereoLabel: '&1' },
      2,
    );

    expect(stereoLabelOfCentre(ket)).toBe('&1');
  });
});
