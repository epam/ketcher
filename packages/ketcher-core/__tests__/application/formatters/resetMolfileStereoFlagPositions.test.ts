import { resetMolfileStereoFlagPositions } from 'application/formatters/resetMolfileStereoFlagPositions';
import { Fragment, StereoFlag } from 'domain/entities/fragment';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

// A chiral centre with bonds of 0.5, as Indigo returns it for a V2000 molfile.
const ketFromIndigo = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0], stereoLabel: 'abs' },
      { label: 'N', location: [0.5, 0, 0] },
      { label: 'O', location: [-0.5, 0, 0] },
      { label: 'F', location: [0, 0.5, 0] },
    ],
    bonds: [
      { type: 1, atoms: [0, 1], stereo: 1 },
      { type: 1, atoms: [0, 2] },
      { type: 1, atoms: [0, 3] },
    ],
  },
});

describe('resetMolfileStereoFlagPositions', () => {
  it('keeps the stereo flag one bond above the fragment after rescaling', () => {
    const struct = new KetSerializer().deserialize(ketFromIndigo);
    const fragment = struct.frags.get(0);
    // the KET reader fixes the place before the structure is rescaled
    expect(fragment?.stereoFlagPosition?.y).toBe(-1.5);

    resetMolfileStereoFlagPositions(struct);
    struct.rescale();

    expect(fragment?.enhancedStereoFlag).toBe(StereoFlag.Abs);
    expect(fragment?.stereoFlagPosition).toBeUndefined();
    // the highest atom is at y = -1 after rescaling
    expect(Fragment.getDefaultStereoFlagPosition(struct, 0)?.y).toBe(-2);
  });
});
