import { Atom, StereoLabel } from 'domain/entities/atom';
import { Bond } from 'domain/entities/bond';
import { Image } from 'domain/entities/image';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { Peptide } from 'domain/entities/Peptide';
import { SGroup } from 'domain/entities/sgroup';
import { SimpleObject, SimpleObjectMode } from 'domain/entities/simpleObject';
import { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import type { MonomerItemType } from 'domain/types';

function chain(bondLengths: number[]): Struct {
  const struct = new Struct();
  let x = 0;
  let previous = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));

  bondLengths.forEach((length) => {
    x += length;
    const next = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, 0) }));
    struct.bonds.add(
      new Bond({
        begin: previous,
        end: next,
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );
    previous = next;
  });

  return struct;
}

function span(struct: Struct): number {
  const first = struct.atoms.get(0);
  const last = struct.atoms.get(struct.atoms.size - 1);
  if (!first || !last) {
    throw new Error('atoms missing');
  }
  return last.pp.x - first.pp.x;
}

describe('Struct.median', () => {
  it('returns -1 for an empty set', () => {
    expect(Struct.median([])).toBe(-1);
  });

  it('returns the middle value for an odd count', () => {
    expect(Struct.median([3, 1, 2])).toBe(2);
  });

  it('averages the two middle values for an even count', () => {
    expect(Struct.median([4, 1, 3, 2])).toBe(2.5);
  });

  it('ignores outliers that would drag the mean away', () => {
    expect(Struct.median([1, 1, 1, 1, 4, 4])).toBe(1);
  });
});

describe('Struct.isRescaleFactorSane', () => {
  it.each([1, 0.01, 100, 0.5, 42])('accepts %p', (scale) => {
    expect(Struct.isRescaleFactorSane(scale)).toBe(true);
  });

  it.each([0.009, 100.1, 0, -1, Infinity, NaN])('rejects %p', (scale) => {
    expect(Struct.isRescaleFactorSane(scale)).toBe(false);
  });
});

describe('Struct.rescale', () => {
  it('normalizes the median bond length to 1', () => {
    const struct = chain([1.54, 1.54, 1.54]);
    struct.rescale();
    expect(struct.getMedianBondLength()).toBeCloseTo(1, 6);
  });

  it('is idempotent — repeated loads do not shrink the structure further', () => {
    const struct = chain([1, 1, 1, 1.6, 1.6]);
    struct.rescale();
    const afterFirst = span(struct);
    struct.rescale();
    expect(span(struct)).toBeCloseTo(afterFirst, 6);
  });

  it('does nothing when the structure has no bonds', () => {
    const struct = new Struct();
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));
    expect(() => struct.rescale()).not.toThrow();
  });

  describe('scale-sanity guard', () => {
    it('rescales at the lower boundary (median 100 → scale 0.01)', () => {
      const struct = chain([100]);
      struct.rescale();
      expect(struct.getMedianBondLength()).toBeCloseTo(1, 6);
    });

    it('rescales at the upper boundary (median 0.01 → scale 100)', () => {
      const struct = chain([0.01]);
      struct.rescale();
      expect(struct.getMedianBondLength()).toBeCloseTo(1, 6);
    });

    it('refuses a median of 10000 (scale would be 0.0001×)', () => {
      const struct = chain([10000]);
      struct.rescale();
      expect(struct.getMedianBondLength()).toBe(10000);
    });

    it('refuses a median of 0.0001 (scale would be 10000×)', () => {
      const struct = chain([0.0001]);
      struct.rescale();
      expect(struct.getMedianBondLength()).toBeCloseTo(0.0001, 8);
    });
  });

  // Issue #5275: a ring with a few distorted bonds used to drag the *average*
  // bond length far from 1, so loading the file shrank everything on the canvas —
  // shapes, texts and images included — not just the distorted ring.
  describe('issue #5275 — distorted bonds must not shrink the rest of the canvas', () => {
    function corruptedRingWithShape(pullDistance: number): Struct {
      const struct = new Struct();
      const ids: number[] = [];

      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        ids.push(
          struct.atoms.add(
            new Atom({
              label: 'C',
              pp: new Vec2(Math.cos(angle), Math.sin(angle)),
            }),
          ),
        );
      }

      // One atom dragged away from the ring, as in the bug report.
      const dragged = struct.atoms.get(ids[0]);
      if (!dragged) {
        throw new Error('atom missing');
      }
      dragged.pp = new Vec2(pullDistance, 0);

      for (let i = 0; i < 6; i++) {
        struct.bonds.add(
          new Bond({
            begin: ids[i],
            end: ids[(i + 1) % 6],
            type: Bond.PATTERN.TYPE.SINGLE,
          }),
        );
      }

      struct.simpleObjects.add(
        new SimpleObject({
          mode: SimpleObjectMode.rectangle,
          pos: [new Vec2(5, 5), new Vec2(7, 6)],
        }),
      );

      return struct;
    }

    function shapeDiagonal(struct: Struct): number {
      const shape = struct.simpleObjects.get(0);
      if (!shape) {
        throw new Error('shape missing');
      }
      return Vec2.dist(shape.pos[0], shape.pos[1]);
    }

    it.each([3, 5, 10])(
      'keeps shape size when one atom is dragged to x=%p',
      (pullDistance) => {
        const struct = corruptedRingWithShape(pullDistance);

        // The mean is what used to cause the shrink; the median is unaffected.
        expect(struct.getAvgBondLength()).toBeGreaterThan(1.5);
        expect(struct.getMedianBondLength()).toBeCloseTo(1, 6);

        const before = shapeDiagonal(struct);
        struct.rescale();
        expect(shapeDiagonal(struct)).toBeCloseTo(before, 6);
      },
    );
  });
});

describe('Struct.setStereoLabelsToAtoms', () => {
  const { STEREO } = Bond.PATTERN;
  const { STEREO_PARITY } = Atom.PATTERN;

  // A carbon with three neighbors is a stereo center for a stereo bond that
  // begins at it.
  function stereoCenter(stereo: number, centerLabel: string | null = null) {
    const struct = new Struct();
    const center = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0), stereoLabel: centerLabel }),
    );
    const [stereoEnd, ...otherEnds] = [
      new Vec2(1, 0),
      new Vec2(-0.5, 0.87),
      new Vec2(-0.5, -0.87),
    ].map((pp) => struct.atoms.add(new Atom({ label: 'C', pp })));

    struct.bonds.add(
      new Bond({
        begin: center,
        end: stereoEnd,
        type: Bond.PATTERN.TYPE.SINGLE,
        stereo,
      }),
    );
    otherEnds.forEach((end) =>
      struct.bonds.add(
        new Bond({ begin: center, end, type: Bond.PATTERN.TYPE.SINGLE }),
      ),
    );
    struct.initHalfBonds();
    struct.initNeighbors();

    return { struct, center };
  }

  it.each([
    { bond: 'up', stereo: STEREO.UP, parity: STEREO_PARITY.ODD },
    { bond: 'down', stereo: STEREO.DOWN, parity: STEREO_PARITY.EVEN },
    { bond: 'either', stereo: STEREO.EITHER, parity: STEREO_PARITY.EITHER },
  ])(
    'gives the center of an $bond bond parity $parity and the abs label',
    ({ stereo, parity }) => {
      const { struct, center } = stereoCenter(stereo);

      struct.setStereoLabelsToAtoms();

      expect(struct.atoms.get(center)).toMatchObject({
        stereoLabel: StereoLabel.Abs,
        stereoParity: parity,
      });
    },
  );

  it('keeps a stereo label already set on the center', () => {
    const andLabel = `${StereoLabel.And}1`;
    const { struct, center } = stereoCenter(STEREO.UP, andLabel);

    struct.setStereoLabelsToAtoms();

    expect(struct.atoms.get(center)).toMatchObject({
      stereoLabel: andLabel,
      stereoParity: STEREO_PARITY.ODD,
    });
  });

  it('clears both ends of a stereo bond whose begin atom has one neighbor', () => {
    const struct = new Struct();
    const begin = struct.atoms.add(
      new Atom({
        label: 'C',
        pp: new Vec2(0, 0),
        stereoLabel: StereoLabel.Abs,
        stereoParity: STEREO_PARITY.ODD,
      }),
    );
    const end = struct.atoms.add(
      new Atom({
        label: 'C',
        pp: new Vec2(1, 0),
        stereoLabel: `${StereoLabel.And}1`,
        stereoParity: STEREO_PARITY.EVEN,
      }),
    );
    struct.bonds.add(
      new Bond({
        begin,
        end,
        type: Bond.PATTERN.TYPE.SINGLE,
        stereo: STEREO.UP,
      }),
    );
    struct.initHalfBonds();
    struct.initNeighbors();

    struct.setStereoLabelsToAtoms();

    [begin, end].forEach((atomId) =>
      expect(struct.atoms.get(atomId)).toMatchObject({
        stereoLabel: null,
        stereoParity: STEREO_PARITY.NONE,
      }),
    );
  });

  it('clears the stereo label of an atom without bonds', () => {
    const struct = new Struct();
    const atomId = struct.atoms.add(
      new Atom({
        label: 'C',
        pp: new Vec2(0, 0),
        stereoLabel: StereoLabel.Abs,
        stereoParity: STEREO_PARITY.ODD,
      }),
    );

    struct.setStereoLabelsToAtoms();

    expect(struct.atoms.get(atomId)).toMatchObject({
      stereoLabel: null,
      stereoParity: STEREO_PARITY.NONE,
    });
  });
});

describe('Struct.applyMonomersTransformations', () => {
  type MonomerTransformation = NonNullable<MonomerItemType['transformation']>;

  const monomerPosition = new Vec2(2, 1);

  function monomerStruct(
    transformation: MonomerTransformation,
    atomPositions: Vec2[],
  ) {
    const struct = new Struct();
    const monomer = new Peptide({
      label: 'A',
      props: {
        MonomerNaturalAnalogCode: 'A',
        MonomerName: 'A',
        Name: 'Alanine',
      },
      struct: new Struct(),
      transformation,
    });
    const sGroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
    sGroup.pp = monomerPosition;
    const sGroupId = struct.sgroups.add(sGroup);
    sGroup.id = sGroupId;

    const atomIds = atomPositions.map((pp) => {
      const atomId = struct.atoms.add(new Atom({ label: 'C', pp }));
      struct.atomAddToSGroup(sGroupId, atomId);
      return atomId;
    });

    return { struct, atomIds };
  }

  function expectPositions(
    struct: Struct,
    atomIds: number[],
    expected: Vec2[],
  ) {
    atomIds.forEach((atomId, index) => {
      const pp = struct.atoms.get(atomId)?.pp;
      expect(pp?.x).toBeCloseTo(expected[index].x);
      expect(pp?.y).toBeCloseTo(expected[index].y);
    });
  }

  it('rotates the monomer atoms about the monomer position by transformation.rotate radians', () => {
    const { struct, atomIds } = monomerStruct({ rotate: Math.PI / 2 }, [
      new Vec2(3, 1),
      new Vec2(2, 3),
    ]);

    struct.applyMonomersTransformations();

    expectPositions(struct, atomIds, [new Vec2(2, 2), new Vec2(0, 1)]);
  });

  it('mirrors the monomer atoms across the vertical line through the monomer position for a horizontal flip', () => {
    const { struct, atomIds } = monomerStruct({ flip: 'horizontal' }, [
      new Vec2(3, 4),
      new Vec2(0.5, -1),
    ]);

    struct.applyMonomersTransformations();

    expectPositions(struct, atomIds, [new Vec2(1, 4), new Vec2(3.5, -1)]);
  });

  it('mirrors the monomer atoms across the horizontal line through the monomer position for a vertical flip', () => {
    const { struct, atomIds } = monomerStruct({ flip: 'vertical' }, [
      new Vec2(3, 4),
      new Vec2(0.5, -1),
    ]);

    struct.applyMonomersTransformations();

    expectPositions(struct, atomIds, [new Vec2(3, -2), new Vec2(0.5, 3)]);
  });
});

describe('Struct image scaling', () => {
  function structWithImage(): Struct {
    const struct = new Struct();
    struct.images.add(
      new Image('data:image/png;base64,AA==', new Vec2(4, 6), new Vec2(1, 2)),
    );
    return struct;
  }

  it('scale resizes an image but keeps its center', () => {
    const struct = structWithImage();

    struct.scale(0.5);

    const image = struct.images.get(0);
    expect(image?.center()).toEqual(new Vec2(4, 6));
    expect(image?.getTopLeftPosition()).toEqual(new Vec2(3.5, 5));
    expect(image?.getBottomRightPosition()).toEqual(new Vec2(4.5, 7));
  });

  it('scaleImageCenters moves the image center only', () => {
    const struct = structWithImage();

    struct.scaleImageCenters(0.5);

    const image = struct.images.get(0);
    expect(image?.center()).toEqual(new Vec2(2, 3));
    expect(image?.getTopLeftPosition()).toEqual(new Vec2(1, 1));
    expect(image?.getBottomRightPosition()).toEqual(new Vec2(3, 5));
  });
});
