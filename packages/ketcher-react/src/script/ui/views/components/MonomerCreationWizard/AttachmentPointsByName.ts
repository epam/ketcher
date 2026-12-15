import type {
  AssignedAttachmentPoint,
  AssignedAttachmentPoints,
  AttachmentPointId,
  AttachmentPointName,
} from 'ketcher-core';

/**
Attachment points are identified by id; the name may repeat while the user is
editing, so every by-name question goes through these helpers.
*/

export const findAttachmentPointByName = (
  attachmentPoints: AssignedAttachmentPoints | undefined,
  name: AttachmentPointName,
): AssignedAttachmentPoint | undefined =>
  attachmentPoints &&
  [...attachmentPoints.values()].find(
    (attachmentPoint) => attachmentPoint.name === name,
  );

export const hasAttachmentPointWithName = (
  attachmentPoints: AssignedAttachmentPoints | undefined,
  name: AttachmentPointName,
): boolean => findAttachmentPointByName(attachmentPoints, name) !== undefined;

export const getAttachmentPointNames = (
  attachmentPoints: AssignedAttachmentPoints,
): AttachmentPointName[] =>
  [...attachmentPoints.values()].map(({ name }) => name);

/**
Ids of every attachment point that shares its name with another one.
*/
export const findDuplicateAttachmentPointIds = (
  attachmentPoints: AssignedAttachmentPoints,
): Set<AttachmentPointId> => {
  const idsByName = new Map<AttachmentPointName, AttachmentPointId[]>();

  attachmentPoints.forEach(({ name }, id) => {
    idsByName.set(name, [...(idsByName.get(name) ?? []), id]);
  });

  return new Set(
    [...idsByName.values()].filter((ids) => ids.length > 1).flat(),
  );
};

/**
Converts to the name-keyed form that is only valid once names are known to be
unique (after the Submit validation).
*/
export const toAttachmentPointsByName = (
  attachmentPoints: AssignedAttachmentPoints,
): Map<AttachmentPointName, [number, number]> =>
  new Map(
    [...attachmentPoints.values()].map(
      ({ name, attachmentAtomId, leavingAtomId }) => [
        name,
        [attachmentAtomId, leavingAtomId],
      ],
    ),
  );

/**
Names of the attachment points that have bonds to the canvas outside the
wizard. The map is keyed by id, so the ids are resolved here: they must never
reach the user.
*/
export const getAttachmentPointNamesWithExternalBonds = (
  assignedAttachmentPoints: AssignedAttachmentPoints,
  attachmentAtomIdsWithExternalBonds:
    Map<AttachmentPointId, [number, number]> | undefined,
): AttachmentPointName[] =>
  [...(attachmentAtomIdsWithExternalBonds?.keys() ?? [])].flatMap((id) => {
    const attachmentPoint = assignedAttachmentPoints.get(id);

    return attachmentPoint ? [attachmentPoint.name] : [];
  });
