import { AttachmentPointName, KetMonomerClass } from 'ketcher-core';
import { NotificationMessages } from './MonomerCreationWizard.constants';
import type { WizardState } from './MonomerCreationWizard.types';
import { buildAssignedAttachmentPointsMap } from './MonomerCreationWizard.utils';
import {
  validateAttachmentPoints,
  validateAttachmentPointsUniqueness,
} from './AttachmentPointsValidation';
import { getAttachmentPointNamesWithExternalBonds } from './AttachmentPointsByName';
import { createAttachmentPoints } from './attachmentPointsTestUtils';

describe('attachment points validation on submit (#8243)', () => {
  it('reports no uniqueness problem for distinct names', () => {
    const { notifications, problematicAttachmentPoints } =
      validateAttachmentPointsUniqueness(
        createAttachmentPoints([
          [AttachmentPointName.R1, [1, 11]],
          [AttachmentPointName.R2, [2, 12]],
        ]),
      );

    expect(notifications.size).toBe(0);
    expect(problematicAttachmentPoints.size).toBe(0);
  });

  it('shows attachmentPointsNotUnique and marks both duplicates', () => {
    const attachmentPoints = createAttachmentPoints([
      [AttachmentPointName.R1, [1, 11]],
      [AttachmentPointName.R1, [2, 12]],
      [AttachmentPointName.R3, [3, 13]],
    ]);

    const { notifications, problematicAttachmentPoints } =
      validateAttachmentPoints(attachmentPoints);

    expect(notifications.get('attachmentPointsNotUnique')).toEqual({
      type: 'error',
      message: NotificationMessages.attachmentPointsNotUnique,
    });
    expect([...problematicAttachmentPoints].sort()).toEqual([0, 1]);
  });

  it('reports duplicates together with a wrong side attachment point order', () => {
    const { notifications, problematicAttachmentPoints } =
      validateAttachmentPoints(
        createAttachmentPoints([
          [AttachmentPointName.R1, [1, 11]],
          [AttachmentPointName.R1, [2, 12]],
          [AttachmentPointName.R4, [3, 13]],
        ]),
      );

    expect(notifications.has('attachmentPointsNotUnique')).toBe(true);
    expect(notifications.has('incorrectAttachmentPointsOrder')).toBe(true);
    expect([...problematicAttachmentPoints].sort()).toEqual([0, 1, 2]);
  });

  it('still reports missing attachment points', () => {
    const { notifications } = validateAttachmentPoints(
      createAttachmentPoints(),
    );

    expect(notifications.has('noAttachmentPoints')).toBe(true);
  });

  describe('RNA preset components', () => {
    const createComponentState = (atoms: number[]): WizardState => ({
      values: {
        type: KetMonomerClass.Base,
        symbol: 'B',
        name: 'Base',
        naturalAnalogue: 'A',
        aliasHELM: '',
        aliasBILN: '',
      },
      errors: {},
      notifications: new Map(),
      structure: { atoms, bonds: [] },
    });

    const validatePerComponent = (
      attachmentPoints: ReturnType<typeof createAttachmentPoints>,
    ) => {
      const sugar = createComponentState([1, 2]);
      const base = createComponentState([3]);
      const byMonomer = buildAssignedAttachmentPointsMap(
        [sugar, base],
        attachmentPoints,
        true,
      );

      return [sugar, base].map((component) => {
        const points = byMonomer.get(component);
        expect(points).toBeDefined();

        return validateAttachmentPointsUniqueness(points!);
      });
    };

    it('allows sugar R1 and base R1 together', () => {
      const results = validatePerComponent(
        createAttachmentPoints([
          [AttachmentPointName.R1, [1, 11]],
          [AttachmentPointName.R1, [3, 13]],
        ]),
      );

      results.forEach(({ notifications, problematicAttachmentPoints }) => {
        expect(notifications.size).toBe(0);
        expect(problematicAttachmentPoints.size).toBe(0);
      });
    });

    it('rejects two R1 inside one component', () => {
      const [sugar, base] = validatePerComponent(
        createAttachmentPoints([
          [AttachmentPointName.R1, [1, 11]],
          [AttachmentPointName.R1, [2, 12]],
          [AttachmentPointName.R1, [3, 13]],
        ]),
      );

      expect(sugar.notifications.has('attachmentPointsNotUnique')).toBe(true);
      expect([...sugar.problematicAttachmentPoints].sort()).toEqual([0, 1]);
      expect(base.notifications.size).toBe(0);
    });
  });
});

describe('"used attachment points" notification text (#8243)', () => {
  const attachmentPoints = createAttachmentPoints([
    [AttachmentPointName.R1, [1, 11]],
    [AttachmentPointName.R2, [2, 12]],
    [AttachmentPointName.R3, [3, 13]],
  ]);

  it('lists attachment point names, not ids', () => {
    const names = getAttachmentPointNamesWithExternalBonds(
      attachmentPoints,
      new Map([
        [0, [1, 11]],
        [1, [2, 12]],
      ]),
    );

    expect(names).toEqual([AttachmentPointName.R1, AttachmentPointName.R2]);
    expect(names.join(' and ')).toBe('R1 and R2');
  });

  it('follows the names after a rename', () => {
    attachmentPoints.get(1)!.name = AttachmentPointName.R5;

    expect(
      getAttachmentPointNamesWithExternalBonds(
        attachmentPoints,
        new Map([[1, [2, 12]]]),
      ),
    ).toEqual([AttachmentPointName.R5]);
  });

  it('skips points that no longer exist and handles no external bonds', () => {
    expect(
      getAttachmentPointNamesWithExternalBonds(
        attachmentPoints,
        new Map([[99, [9, 19]]]),
      ),
    ).toEqual([]);
    expect(
      getAttachmentPointNamesWithExternalBonds(attachmentPoints, undefined),
    ).toEqual([]);
  });
});
