import { AttachmentGroup, Atom, Bond, Struct, Vec2 } from 'domain/entities';
import {
  findFirstHapticBondIdForAttachmentGroup,
  getLabelOffsetsAlongDirection,
  getOccupiedLabelOffsets,
  selectFreeAttachmentGroupQuadrant,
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

describe('selectFreeAttachmentGroupQuadrant', () => {
  // Relative coords from the rotated 3-carbon verify fixtures (probe ≈ 0.31).
  // Intra-AG bonds count as blockers; each rotation leaves one free quadrant.
  const PROBE = 0.31;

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

  it('prefers top when AG bonds leave only the top probe free', () => {
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(0.786566, -0.353553),
      new Vec2(0.079459, 0.353553),
      new Vec2(-0.786566, -0.146447),
    ]);
    expect(
      selectFreeAttachmentGroupQuadrant(struct, attachmentGroupId, PROBE),
    ).toBe('top');
  });

  it('picks bottom when AG bonds leave only the bottom probe free', () => {
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(-0.786566, 0.353553),
      new Vec2(-0.079459, -0.353553),
      new Vec2(0.786566, 0.146447),
    ]);
    expect(
      selectFreeAttachmentGroupQuadrant(struct, attachmentGroupId, PROBE),
    ).toBe('bottom');
  });

  it('picks left when AG bonds leave only the left probe free', () => {
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(-0.353553, -0.786566),
      new Vec2(0.353553, -0.079459),
      new Vec2(-0.146447, 0.786566),
    ]);
    expect(
      selectFreeAttachmentGroupQuadrant(struct, attachmentGroupId, PROBE),
    ).toBe('left');
  });

  it('picks right when AG bonds leave only the right probe free', () => {
    const { struct, attachmentGroupId } = createBentStruct([
      new Vec2(0.353553, 0.786566),
      new Vec2(-0.353553, 0.079459),
      new Vec2(0.146447, -0.786566),
    ]);
    expect(
      selectFreeAttachmentGroupQuadrant(struct, attachmentGroupId, PROBE),
    ).toBe('right');
  });

  it('falls back to top when every quadrant is blocked', () => {
    // Horizontal 2-atom AG: the through-center bond blocks all four probes.
    const struct = new Struct();
    const firstCarbonId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(-1, 0) }),
    );
    const secondCarbonId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0) }),
    );
    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: firstCarbonId,
        end: secondCarbonId,
      }),
    );
    const attachmentGroup = new AttachmentGroup({
      atomIds: [firstCarbonId, secondCarbonId],
    });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);

    expect(
      selectFreeAttachmentGroupQuadrant(struct, attachmentGroupId, PROBE),
    ).toBe('top');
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

  it('avoids the double-bond side of an upward-opening V', () => {
    // Propene-like: terminals up, vertex below. Top sits in the V interior
    // next to the double bond’s inner stroke; clearance prefers left/bottom.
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
    ).not.toBe('top');
    expect(
      selectUnoccupiedAttachmentGroupQuadrant(
        struct,
        attachmentGroupId,
        LABEL_OFFSET,
      ),
    ).not.toBe('right');
  });

  it('places labels on the open side for Y-flipped propene (apex up)', () => {
    // KET import flips Y: apex above the AG. Toward-apex would pick top and
    // overlap the double bond; clearance picks the open bottom.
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
});
