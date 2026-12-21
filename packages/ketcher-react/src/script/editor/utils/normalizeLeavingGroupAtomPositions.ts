import { type AttachmentPointName, type Struct, Vec2 } from 'ketcher-core';

export const normalizeLeavingGroupAtomPositions = (
  struct: Struct,
  attachmentPoints: Map<AttachmentPointName, [number, number]>,
  maxBondLength = 1,
): void => {
  attachmentPoints.forEach(([attachmentAtomId, leavingAtomId]) => {
    const attachmentAtom = struct.atoms.get(attachmentAtomId);
    const leavingAtom = struct.atoms.get(leavingAtomId);

    if (!attachmentAtom?.pp || !leavingAtom?.pp) {
      return;
    }

    const direction = Vec2.diff(leavingAtom.pp, attachmentAtom.pp);
    const distance = direction.length();

    if (distance <= maxBondLength) {
      return;
    }

    leavingAtom.pp = attachmentAtom.pp.add(
      direction.scaled(maxBondLength / distance),
    );
  });
};
