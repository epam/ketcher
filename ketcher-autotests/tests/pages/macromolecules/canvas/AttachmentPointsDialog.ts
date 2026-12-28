import { Page, Locator } from '@playwright/test';
import {
  LeftMonomerAttachmentPointButton,
  MonomerOverview,
  RightMonomerAttachmentPointButton,
} from '../constants/attachmentPointsDialog/Constants';
import { AttachmentPoint } from '@utils/macromolecules/monomer';

type AttachmentPointsDialogLocators = {
  window: Locator;
  closeButton: Locator;
  expandWindowButton: Locator;
  leftMonomerOverview: Locator;
  rightMonomerOverview: Locator;
  connectButton: Locator;
  reconnectButton: Locator;
  cancelButton: Locator;
};

export const AttachmentPointsDialog = (page: Page) => {
  const locators: AttachmentPointsDialogLocators = {
    window: page.getByTestId('monomer-connection-modal'),
    closeButton: page.getByTestId('close-window-button'),
    expandWindowButton: page.getByTestId('expand-window-button'),
    leftMonomerOverview: page.getByTestId(MonomerOverview.LeftMonomer),
    rightMonomerOverview: page.getByTestId(MonomerOverview.RightMonomer),
    connectButton: page.getByTestId('Connect-button'),
    reconnectButton: page.getByTestId('Reconnect-button'),
    cancelButton: page.getByTestId('cancel-button'),
  };

  const pageObject = {
    ...locators,

    attachmentPointLabel(side: 'left' | 'right', label: AttachmentPoint) {
      const overview =
        side === 'left'
          ? locators.leftMonomerOverview
          : locators.rightMonomerOverview;
      return overview
        .locator('text')
        .filter({ hasText: new RegExp(`^${label}$`) });
    },

    async isVisible() {
      return await locators.window.isVisible();
    },

    async close() {
      await locators.closeButton.click();
      await locators.closeButton.waitFor({ state: 'detached' });
    },

    async expandWindow() {
      await locators.expandWindowButton.click();
    },

    async selectAttachmentPoints(buttons: {
      leftMonomer?: AttachmentPoint;
      rightMonomer?: AttachmentPoint;
    }) {
      await pageObject.window.waitFor({ state: 'visible' });
      const leftAttachmentPointButton = buttons.leftMonomer
        ? LeftMonomerAttachmentPointButton[buttons.leftMonomer]
        : undefined;
      const rightAttachmentPointButton = buttons.rightMonomer
        ? RightMonomerAttachmentPointButton[buttons.rightMonomer]
        : undefined;

      if (
        leftAttachmentPointButton &&
        !(await pageObject.isActive(leftAttachmentPointButton))
      ) {
        await page.getByTestId(leftAttachmentPointButton).click();
      }
      if (
        rightAttachmentPointButton &&
        !(await pageObject.isActive(rightAttachmentPointButton))
      ) {
        await page.getByTestId(rightAttachmentPointButton).click();
      }
    },

    async isActive(button: string): Promise<boolean> {
      return (
        (await page.getByTestId(button).getAttribute('data-isactive')) ===
        'true'
      );
    },

    async reconnect() {
      await locators.reconnectButton.click();
    },

    async connect() {
      await locators.connectButton.click();
    },

    async cancel() {
      await locators.cancelButton.click();
    },
  };

  return pageObject;
};

export type AttachmentPointsDialogLocatorsType = ReturnType<
  typeof AttachmentPointsDialog
>;
