import { AttachmentGroup, Atom, Bond, Struct, Vec2 } from 'domain/entities';
import {
  findFirstHapticBondIdForAttachmentGroup,
  getLabelOffsetsAlongDirection,
  getOccupiedLabelOffsets,
  selectUnoccupiedAttachmentGroupQuadrant,
} from '../attachmentGroupLabelPlacement';

describe('getLabelOffsetsAlongDirection', () => {
  const offset = 1;

  it('places radical left and charge right when along points screen-up', () => {
    const { charge, radical } = getLabelOffsetsAlongDirection(
      new Vec2(0, -1),
      offset,
    );

    expect(radical.x).toBeCloseTo(-1);
    expect(radical.y).toBeCloseTo(-1);
    expect(charge.x).toBeCloseTo(1);
    expect(charge.y).toBeCloseTo(-1);
  });

  it('rotates continuously when along points right', () => {
    const { charge, radical } = getLabelOffsetsAlongDirection(
      new Vec2(1, 0),
      offset,
    );

    expect(radical.x).toBeCloseTo(1);
    expect(radical.y).toBeCloseTo(-1);
    expect(charge.x).toBeCloseTo(1);
    expect(charge.y).toBeCloseTo(1);
  });
});

describe('occupied haptic-bond selection', () => {
  function createOccupiedStruct() {
    const struct = new Struct();
    const firstCarbonId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const secondCarbonId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0) }),
    );
    const firstMetalId = struct.atoms.add(
      new Atom({ label: 'Fe', pp: new Vec2(0.5, -2) }),
    );
    const secondMetalId = struct.atoms.add(
      new Atom({ label: 'Fe', pp: new Vec2(0.5, 2) }),
    );
    const attachmentGroup = new AttachmentGroup({
      atomIds: [firstCarbonId, secondCarbonId],
    });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);

    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: firstCarbonId,
        end: secondCarbonId,
      }),
    );
    const firstHapticBondId = struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.HAPTIC,
        begin: firstMetalId,
        end: attachmentGroupId,
      }),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.HAPTIC,
        begin: secondMetalId,
        end: attachmentGroupId,
      }),
    );

    return { struct, attachmentGroupId, firstHapticBondId };
  }

  it('uses the first haptic bond found on the attachment group', () => {
    const { struct, attachmentGroupId, firstHapticBondId } =
      createOccupiedStruct();

    expect(
      findFirstHapticBondIdForAttachmentGroup(struct, attachmentGroupId),
    ).toBe(firstHapticBondId);

    const offsets = getOccupiedLabelOffsets(struct, attachmentGroupId, 1);
    expect(offsets).not.toBeNull();
    // First metal is above the AG (negative Y), so radical left / charge right.
    expect(offsets!.radical.x).toBeLessThan(0);
    expect(offsets!.charge.x).toBeGreaterThan(0);
    expect(offsets!.radical.y).toBeLessThan(0);
    expect(offsets!.charge.y).toBeLessThan(0);
  });
});

describe('selectUnoccupiedAttachmentGroupQuadrant', () => {
  const LABEL_OFFSET = 0.25;

  function createBentStruct(relativePositions: Vec2[]) {
    const struct = new Struct();
    const atomIds = relativePositions.map((pp) =>
      struct.atoms.add(new Atom({ label: 'C', pp })),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: atomIds[0],
        end: atomIds[1],
      }),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.DOUBLE,
        begin: atomIds[1],
        end: atomIds[2],
      }),
    );
    const attachmentGroup = new AttachmentGroup({ atomIds });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);
    return { struct, attachmentGroupId };
  }

  it('places labels on the open side of an upward-opening V', () => {
    // Propene-like: terminals up, vertex below. Open wedge is top; member
    // centerline clearance prefers that side over the bond arms.
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(-0.8, -0.5),
      new Vec2(0, 0.2),
      new Vec2(0.8, -0.5),
    ]);
    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        struct,
        attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).toBe('top');
  });

  it('places labels on the open side for Y-flipped propene (apex up)', () => {
    // KET import flips Y: apex above the AG. Toward-apex would pick top and
    // overlap the member bonds; clearance picks the open bottom.
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(0, 0.707107),
      new Vec2(0.707107, 0),
      new Vec2(1.573132, 0.5),
    ]);
    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        struct,
        attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).toBe('bottom');
  });

  it('matches free open sides for bent rotations', () => {
    const openTop = createBentStruct([
      new Vec2(0.786566, -0.353553),
      new Vec2(0.079459, 0.353553),
      new Vec2(-0.786566, -0.146447),
    ]);
    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        openTop.struct,
        openTop.attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).toBe('top');

    const openBottom = createBentStruct([
      new Vec2(-0.786566, 0.353553),
      new Vec2(-0.079459, -0.353553),
      new Vec2(0.786566, 0.146447),
    ]);
    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        openBottom.struct,
        openBottom.attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).toBe('bottom');
  });

  it('ignores bonds outside the attachment group', () => {
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(0, 0.707107),
      new Vec2(0.707107, 0),
      new Vec2(1.573132, 0.5),
    ]);
    // Nearby foreign bond above the AG must not flip the open-side choice.
    const foreignA = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0.7, -0.5) }),
    );
    const foreignB = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0.7, -1.5) }),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.DOUBLE,
        begin: foreignA,
        end: foreignB,
      }),
    );

    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        struct,
        attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).toBe('bottom');
  });

  it('keeps top when a ring AG leaves the center probe free under rotation', () => {
    // Hexagon large enough that member bonds stay outside 1.5× marker radius
    // (LABEL_OFFSET 0.25 → probe ≈ 0.78). Rotation must not change the side.
    function createRing(angleOffset: number) {
      const struct = new Struct();
      const radius = 2;
      const atomIds = [0, 1, 2, 3, 4, 5].map((index) => {
        const angle = angleOffset + (index * Math.PI) / 3;
        return struct.atoms.add(
          new Atom({
            label: 'C',
            pp: new Vec2(radius * Math.cos(angle), radius * Math.sin(angle)),
          }),
        );
      });
      for (let index = 0; index < 6; index += 1) {
        struct.bonds.add(
          new Bond({
            type:
              index % 2 === 0
                ? Bond.PATTERN.TYPE.SINGLE
                : Bond.PATTERN.TYPE.DOUBLE,
            begin: atomIds[index],
            end: atomIds[(index + 1) % 6],
          }),
        );
      }
      const attachmentGroup = new AttachmentGroup({ atomIds });
      attachmentGroup.recalculatePosition(struct.atoms);
      const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);
      return { struct, attachmentGroupId };
    }

    for (const angle of [0, Math.PI / 12, Math.PI / 6, Math.PI / 4]) {
      const { struct, attachmentGroupId } = createRing(angle);
      expect(
        selectUnoccupiedAttachmentGroupQuadrant(
          struct,
          attachmentGroupId,
          LABEL_OFFSET,
        ),
      ).toBe('top');
    }
  });
});
