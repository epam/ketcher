import type {
  AssignedAttachmentPoints,
  AttachmentPointName,
} from 'ketcher-core';

// Builds assigned attachment points with sequential ids.
export const createAttachmentPoints = (
  entries: Array<[AttachmentPointName, [number, number]]> = [],
  firstId = 0,
): AssignedAttachmentPoints =>
  new Map(
    entries.map(([name, [attachmentAtomId, leavingAtomId]], index) => [
      firstId + index,
      { name, attachmentAtomId, leavingAtomId },
    ]),
  );

// Subset of attachment points by id, sharing the entries with the source.
export const pickAttachmentPoints = (
  source: AssignedAttachmentPoints,
  ...ids: number[]
): AssignedAttachmentPoints =>
  new Map(
    ids.map((id) => {
      const attachmentPoint = source.get(id);
      if (!attachmentPoint) {
        throw new Error(`No attachment point with id ${id}`);
      }
      return [id, attachmentPoint];
    }),
  );
