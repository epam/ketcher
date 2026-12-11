import { KetSerializer } from 'domain/serializers';
import { StereoFlag } from 'domain/entities/fragment';

// A wedge bond from a carbon with three more neighbours and no stereo label.
const ketWithUnlabelledCentre = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0] },
      { label: 'F', location: [0, 1, 0] },
      { label: 'Cl', location: [0.87, -0.5, 0] },
      { label: 'Br', location: [-0.87, -0.5, 0] },
    ],
    bonds: [
      { type: 1, atoms: [0, 1], stereo: 1 },
      { type: 1, atoms: [0, 2] },
      { type: 1, atoms: [0, 3] },
    ],
  },
});

describe('stereo flag of a centre that gets the default label', () => {
  it('is set as soon as the structure is read', () => {
    const struct = new KetSerializer().deserialize(ketWithUnlabelledCentre);

    expect(struct.atoms.get(0)?.stereoLabel).toBe('abs');
    expect(struct.frags.get(0)?.enhancedStereoFlag).toBe(StereoFlag.Abs);
  });

  it('is the same after the structure is cloned', () => {
    const struct = new KetSerializer()
      .deserialize(ketWithUnlabelledCentre)
      .clone();

    expect(struct.frags.get(0)?.enhancedStereoFlag).toBe(StereoFlag.Abs);
  });
});
