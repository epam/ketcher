import { Page, Locator } from '@playwright/test';
import { clickOnCanvas } from '@utils/clicks';
import { waitForRender, waitForSpinnerFinishedWork } from '@utils/common';

type CommonTopLeftToolbarLocators = {
  clearCanvasButton: Locator;
  openButton: Locator;
  saveButton: Locator;
  undoButton: Locator;
  redoButton: Locator;
};

export const CommonTopLeftToolbar = (page: Page) => {
  const locators: CommonTopLeftToolbarLocators = {
    clearCanvasButton: page
      .getByTestId('clear-canvas')
      .filter({ has: page.locator(':visible') }),
    openButton: page
      .getByTestId('open-file-button')
      .filter({ has: page.locator(':visible') }),
    saveButton: page
      .getByTestId('save-file-button')
      .filter({ has: page.locator(':visible') }),
    undoButton: page
      .getByTestId('undo')
      .filter({ has: page.locator(':visible') }),
    redoButton: page
      .getByTestId('redo')
      .filter({ has: page.locator(':visible') }),
  };

  const closeWindowXButton = page.getByTestId('close-window-button');

  return {
    ...locators,

    async clearCanvas(maxAttempts = 10) {
      let attempts = 0;

      while (attempts < maxAttempts) {
        try {
          await locators.clearCanvasButton.click({
            force: false,
            timeout: 1000,
          });
          return;
        } catch {
          attempts++;
          await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
          await page.keyboard.press('Escape');
          await page.waitForTimeout(100);
          if (await closeWindowXButton.first().isVisible()) {
            await closeWindowXButton.first().click();
            await closeWindowXButton.first().waitFor({ state: 'detached' });
          }
        }
      }

      throw new Error('Failed to click Clear Canvas button after max attempts');
    },

    async openFile() {
      await locators.openButton.click();
    },

    async saveFile() {
      await waitForSpinnerFinishedWork(
        page,
        async () => await locators.saveButton.click(),
      );
    },

    async undo() {
      await waitForRender(page, async () => {
        await locators.undoButton.click();
      });
    },

    async redo() {
      await waitForRender(page, async () => {
        await locators.redoButton.click();
      });
    },
  };
};

export type CommonTopLeftToolbarType = ReturnType<typeof CommonTopLeftToolbar>;
