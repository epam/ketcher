import {
  type AssignedAttachmentPoints,
  getAttachmentPointNumberFromLabel,
} from 'ketcher-core';
import { NotificationMessages } from './MonomerCreationWizard.constants';
import type {
  WizardNotification,
  WizardNotificationId,
} from './MonomerCreationWizard.types';
import { findDuplicateAttachmentPointIds } from './AttachmentPointsByName';

/**
Names may repeat while editing (renaming never swaps points), so the
duplicates are reported on submit and every involved point is marked.
*/
export const validateAttachmentPointsUniqueness = (
  attachmentPoints: AssignedAttachmentPoints,
) => {
  const notifications = new Map<WizardNotificationId, WizardNotification>();
  const problematicAttachmentPoints =
    findDuplicateAttachmentPointIds(attachmentPoints);

  if (problematicAttachmentPoints.size > 0) {
    notifications.set('attachmentPointsNotUnique', {
      type: 'error',
      message: NotificationMessages.attachmentPointsNotUnique,
    });
  }

  return { notifications, problematicAttachmentPoints };
};

export const validateAttachmentPoints = (
  attachmentPoints: AssignedAttachmentPoints,
) => {
  const { notifications, problematicAttachmentPoints } =
    validateAttachmentPointsUniqueness(attachmentPoints);

  if (attachmentPoints.size === 0) {
    notifications.set('noAttachmentPoints', {
      type: 'error',
      message: NotificationMessages.noAttachmentPoints,
    });

    return { notifications, problematicAttachmentPoints };
  }

  const sideAttachmentPoints = [...attachmentPoints.entries()].filter(
    ([, { name }]) => getAttachmentPointNumberFromLabel(name) > 2,
  );

  if (sideAttachmentPoints.length === 0) {
    return { notifications, problematicAttachmentPoints };
  }

  const expectedSequence: number[] = [];
  for (let i = 3; i < 3 + sideAttachmentPoints.length; i++) {
    expectedSequence.push(i);
  }

  let hasIncorrectOrder = false;
  sideAttachmentPoints.forEach(([id, { name }]) => {
    if (expectedSequence.includes(getAttachmentPointNumberFromLabel(name))) {
      return;
    }

    hasIncorrectOrder = true;
    problematicAttachmentPoints.add(id);
  });

  if (hasIncorrectOrder) {
    notifications.set('incorrectAttachmentPointsOrder', {
      type: 'error',
      message: NotificationMessages.incorrectAttachmentPointsOrder,
    });
  }

  return { notifications, problematicAttachmentPoints };
};
