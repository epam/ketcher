import type { Struct } from 'domain/entities';
import { AttachmentPoints } from 'domain/entities/atom';
import type { initiallySelectedType } from 'domain/entities/BaseMicromoleculeEntity';
import { RGroupAttachmentPoint } from 'domain/entities/rgroupAttachmentPoint';
import {
  atomToStruct,
  bondToStruct,
  rglabelToStruct,
} from './atomBondToStruct';
import type { KetFragment, KetItem } from './types';

/**
 * Adds the atoms and bonds of every fragment to the struct. Atom numbers of a
 * fragment start at 0 inside it, so `onFragmentAdded` gets the number of
 * atoms added before that fragment, for anything else that refers to its
 * atoms.
 */
export function mergeFragmentsToStruct(
  ketItem: KetItem,
  struct: Struct,
  onFragmentAdded?: (fragment: KetFragment, atomsOffset: number) => void,
): Struct {
  let atomsOffset = 0;
  if (ketItem.fragments) {
    ketItem.fragments.forEach((fragment) => {
      fragment.atoms?.forEach((atom) => {
        const atomId = struct.atoms.add(
          atom.type === 'rg-label' ? rglabelToStruct(atom) : atomToStruct(atom),
        );
        addRGroupAttachmentPointsToStruct(
          struct,
          atomId,
          atom.attachmentPoints,
          atom.selected,
        );
      });
      fragment.bonds?.forEach((bond) =>
        struct.bonds.add(bondToStruct(bond, atomsOffset)),
      );
      onFragmentAdded?.(fragment, atomsOffset);
      atomsOffset += fragment.atoms?.length ?? 0;
    });
  }
  return struct;
}

export function addRGroupAttachmentPointsToStruct(
  struct: Struct,
  attachedAtomId: number,
  attachmentPoints: AttachmentPoints | null | undefined,
  initiallySelected?: initiallySelectedType,
) {
  const rgroupAttachmentPoints: RGroupAttachmentPoint[] = [];
  if (attachmentPoints === AttachmentPoints.FirstSideOnly) {
    rgroupAttachmentPoints.push(
      new RGroupAttachmentPoint(attachedAtomId, 'primary', initiallySelected),
    );
  } else if (attachmentPoints === AttachmentPoints.SecondSideOnly) {
    rgroupAttachmentPoints.push(
      new RGroupAttachmentPoint(attachedAtomId, 'secondary', initiallySelected),
    );
  } else if (attachmentPoints === AttachmentPoints.BothSides) {
    rgroupAttachmentPoints.push(
      new RGroupAttachmentPoint(attachedAtomId, 'primary', initiallySelected),
      new RGroupAttachmentPoint(attachedAtomId, 'secondary', initiallySelected),
    );
  }
  rgroupAttachmentPoints.forEach((rgroupAttachmentPoint) => {
    struct.rgroupAttachmentPoints.add(rgroupAttachmentPoint);
  });
}
