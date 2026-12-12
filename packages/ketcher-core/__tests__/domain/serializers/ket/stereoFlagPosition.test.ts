import { KetSerializer } from 'domain/serializers';

const ketWithStereoCentre = (stereoFlagPosition?: object) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      ...(stereoFlagPosition ? { stereoFlagPosition } : {}),
      atoms: [
        { label: 'C', location: [0, 0, 0], stereoLabel: 'abs' },
        { label: 'F', location: [0, 2, 0] },
        { label: 'Cl', location: [1.7, -1, 0] },
        { label: 'Br', location: [-1.7, -1, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1], stereo: 1 },
        { type: 1, atoms: [0, 2] },
        { type: 1, atoms: [0, 3] },
      ],
    },
  });

describe('stereo flag position read from KET', () => {
  it('stays unset when the KET gives none', () => {
    const struct = new KetSerializer().deserialize(ketWithStereoCentre());

    expect(struct.frags.get(0)?.enhancedStereoFlag).toBeDefined();
    expect(struct.frags.get(0)?.stereoFlagPosition).toBeUndefined();
  });

  it('is kept when the KET gives one', () => {
    const struct = new KetSerializer().deserialize(
      ketWithStereoCentre({ x: 5, y: 5, z: 0 }),
    );

    expect(struct.frags.get(0)?.stereoFlagPosition).toMatchObject({
      x: 5,
      y: 5,
    });
  });
});
