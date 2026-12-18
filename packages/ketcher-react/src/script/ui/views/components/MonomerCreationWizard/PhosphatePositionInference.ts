import {
  type AssignedAttachmentPoints,
  AttachmentPointName,
} from 'ketcher-core';
import { getAttachmentPointNames } from './AttachmentPointsByName';

type PhosphatePosition = '3' | '5';

const inferPhosphatePositionFromSugar = (
  externalAttachmentPoints: AttachmentPointName[],
): PhosphatePosition | undefined => {
  const hasR1 = externalAttachmentPoints.includes(AttachmentPointName.R1);
  const hasR2 = externalAttachmentPoints.includes(AttachmentPointName.R2);

  if (hasR1 === hasR2) {
    return undefined;
  }

  return hasR1 ? '3' : '5';
};

const inferPhosphatePositionFromPhosphate = (
  externalAttachmentPoints: AttachmentPointName[],
): PhosphatePosition | undefined => {
  const hasR1 = externalAttachmentPoints.includes(AttachmentPointName.R1);
  const hasR2 = externalAttachmentPoints.includes(AttachmentPointName.R2);

  if (hasR1 === hasR2) {
    return undefined;
  }

  return hasR1 ? '5' : '3';
};

export const inferPhosphatePosition = (
  sugarAttachmentPoints: AssignedAttachmentPoints,
  phosphateAttachmentPoints: AssignedAttachmentPoints,
): PhosphatePosition => {
  const positionFromSugar = inferPhosphatePositionFromSugar([
    ...getAttachmentPointNames(sugarAttachmentPoints),
  ]);
  const positionFromPhosphate = inferPhosphatePositionFromPhosphate([
    ...getAttachmentPointNames(phosphateAttachmentPoints),
  ]);

  if (positionFromSugar && positionFromPhosphate) {
    return positionFromSugar === positionFromPhosphate
      ? positionFromSugar
      : '3';
  }

  return positionFromSugar ?? positionFromPhosphate ?? '3';
};
