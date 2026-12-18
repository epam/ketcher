import { type AssignedAttachmentPoints, KetMonomerClass } from 'ketcher-core';
import { findAttachmentPointByName } from './AttachmentPointsByName';
import { getValidationRuleForMonomerType } from './MonomerValidationRules';
import type { WizardNotification } from './MonomerCreationWizard.types';
import type { Editor } from 'src/script/editor/Editor';

const getNotificationIdForMonomerType = (
  monomerType: KetMonomerClass | 'rnaPreset',
): string => {
  switch (monomerType) {
    case KetMonomerClass.AminoAcid: {
      return 'aminoAcidLeavingGroupWarning';
    }
    case KetMonomerClass.Sugar: {
      return 'sugarLeavingGroupWarning';
    }
    case KetMonomerClass.Base: {
      return 'baseLeavingGroupWarning';
    }
    case KetMonomerClass.Phosphate: {
      return 'phosphateLeavingGroupWarning';
    }
    case KetMonomerClass.RNA: {
      return 'nucleotideLeavingGroupWarning';
    }
    default: {
      return 'nucleotideLeavingGroupWarning';
    }
  }
};

export const validateMonomerLeavingGroups = (
  editor: Editor,
  monomerType: KetMonomerClass | 'rnaPreset',
  assignedAttachmentPoints: AssignedAttachmentPoints,
): Map<string, WizardNotification> => {
  const notifications = new Map<string, WizardNotification>();
  const validationRule = getValidationRuleForMonomerType(monomerType);

  if (!validationRule) {
    return notifications;
  }

  const struct = editor.struct();
  let hasWarning = false;

  for (const requirement of validationRule.requirements) {
    const attachmentPoint = findAttachmentPointByName(
      assignedAttachmentPoints,
      requirement.attachmentPoint,
    );

    if (attachmentPoint) {
      const { leavingAtomId } = attachmentPoint;
      const leavingAtom = struct.atoms.get(leavingAtomId);

      if (
        leavingAtom &&
        leavingAtom.label !== requirement.expectedLeavingGroup
      ) {
        hasWarning = true;
        break;
      }
    }
  }

  if (hasWarning) {
    const notificationId = getNotificationIdForMonomerType(monomerType);
    notifications.set(notificationId, {
      type: 'warning',
      message: validationRule.warningMessage,
    });
  }

  return notifications;
};
