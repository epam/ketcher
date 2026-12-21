import { Atom, AttachmentPointName, Struct, Vec2 } from 'ketcher-core';
import { normalizeLeavingGroupAtomPositions } from './normalizeLeavingGroupAtomPositions';

const addAtom = (struct: Struct, x: number, y: number) =>
  struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, y) }));

describe('normalizeLeavingGroupAtomPositions', () => {
  it('clamps a stretched bond to the standard bond length (1) and leaves other atoms untouched', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 10, 0);
    const leavingAtomId = addAtom(struct, 13, 4);
    const unrelatedAtomId = addAtom(struct, 20, 20);

    normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = struct.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(10.6);
    expect(leavingAtom?.pp.y).toBeCloseTo(0.8);

    const unrelatedAtom = struct.atoms.get(unrelatedAtomId);
    expect(unrelatedAtom?.pp.x).toBeCloseTo(20);
    expect(unrelatedAtom?.pp.y).toBeCloseTo(20);
  });

  it('leaves a shorter-than-standard bond unchanged', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 2, 2);
    const leavingAtomId = addAtom(struct, 2.5, 2);

    normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = struct.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(2.5);
    expect(leavingAtom?.pp.y).toBeCloseTo(2);
  });

  it('leaves a standard-length bond unchanged', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 0, 0);
    const leavingAtomId = addAtom(struct, 1, 0);

    normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = struct.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(1);
    expect(leavingAtom?.pp.y).toBeCloseTo(0);
  });

  it('ignores coinciding attachment and leaving atoms', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 1, 2);
    const leavingAtomId = addAtom(struct, 1, 2);

    normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = struct.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(1);
    expect(leavingAtom?.pp.y).toBeCloseTo(2);
  });

  it('ignores missing atom IDs', () => {
    const struct = new Struct();
    const leavingAtomId = addAtom(struct, 13, 4);

    expect(() =>
      normalizeLeavingGroupAtomPositions(
        struct,
        new Map([
          [AttachmentPointName.R1, [999, leavingAtomId]],
          [AttachmentPointName.R2, [leavingAtomId, 999]],
        ]),
      ),
    ).not.toThrow();

    const leavingAtom = struct.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(13);
    expect(leavingAtom?.pp.y).toBeCloseTo(4);
  });

  it('handles multiple attachment points independently', () => {
    const struct = new Struct();
    const r1AttachmentAtomId = addAtom(struct, 10, 0);
    const r1LeavingAtomId = addAtom(struct, 13, 4);
    const r2AttachmentAtomId = addAtom(struct, 0, 0);
    const r2LeavingAtomId = addAtom(struct, 1, 0);

    normalizeLeavingGroupAtomPositions(
      struct,
      new Map([
        [AttachmentPointName.R1, [r1AttachmentAtomId, r1LeavingAtomId]],
        [AttachmentPointName.R2, [r2AttachmentAtomId, r2LeavingAtomId]],
      ]),
    );

    const r1LeavingAtom = struct.atoms.get(r1LeavingAtomId);
    expect(r1LeavingAtom?.pp.x).toBeCloseTo(10.6);
    expect(r1LeavingAtom?.pp.y).toBeCloseTo(0.8);

    const r2LeavingAtom = struct.atoms.get(r2LeavingAtomId);
    expect(r2LeavingAtom?.pp.x).toBeCloseTo(1);
    expect(r2LeavingAtom?.pp.y).toBeCloseTo(0);
  });
});
