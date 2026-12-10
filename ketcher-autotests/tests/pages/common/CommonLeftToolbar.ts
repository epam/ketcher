import { Page, Locator } from '@playwright/test';
import { waitForRender } from '@utils/common/loaders/waitForRender';
import { SelectionToolType } from '../constants/areaSelectionTool/Constants';
import {
  MacroBondTool,
  MicroBondTool,
} from '../constants/bondSelectionTool/Constants';

type LeftToolbarLocators = {
  handToolButton: Locator;
  areaSelectionDropdownButton: Locator;
  areaSelectionDropdownExpandButton: Locator;
  toolSelectionDropdownPanel: Locator;
  eraseButton: Locator;
  bondSelectionDropdownButton: Locator;
  bondSelectionDropdownExpandButton: Locator;
  bondMultiToolSection: Locator;
};

export const CommonLeftToolbar = (page: Page) => {
  const bondToolbarActionTimeout = 5000;
  const bondTypeButtonVisibleTimeout = 1500;
  const locators: LeftToolbarLocators = {
    handToolButton: page
      .getByTestId('hand')
      .filter({ has: page.locator(':visible') }),
    areaSelectionDropdownButton: page
      .getByTestId('select-drop-down-button')
      .filter({ has: page.locator(':visible') }),
    areaSelectionDropdownExpandButton: page
      .getByTestId('select-drop-down-button')
      .filter({ has: page.locator(':visible') })
      .getByTestId('dropdown-expand'),
    eraseButton: page
      .getByTestId('erase')
      .filter({ has: page.locator(':visible') }),
    bondSelectionDropdownButton: page
      .getByTestId('bonds-drop-down-button')
      .filter({ has: page.locator(':visible') }),
    bondSelectionDropdownExpandButton: page
      .getByTestId('bonds-drop-down-button')
      .filter({ has: page.locator(':visible') })
      .getByTestId('dropdown-expand'),
    bondMultiToolSection: page.getByTestId('multi-tool-dropdown').first(),
    toolSelectionDropdownPanel: page
      .getByTestId('multi-tool-dropdown')
      .filter({ has: page.locator(':visible') }),
  };

  const pageObject = {
    ...locators,

    async handTool() {
      await locators.handToolButton.click();
    },

    async areaSelectionTool(
      toolType: SelectionToolType = SelectionToolType.Rectangle,
    ) {
      if (
        (await this.isAreaSelectionToolActive()) &&
        (await this.isAreaSelectionToolSelected(toolType))
      ) {
        return;
      }

      if (
        !(await this.isAreaSelectionToolActive()) &&
        (await this.isAreaSelectionToolSelected(toolType))
      ) {
        await locators.areaSelectionDropdownButton.click();
        return;
      }

      if (
        (await this.isAreaSelectionToolActive()) &&
        !(await this.isAreaSelectionToolSelected(toolType))
      ) {
        await page.waitForTimeout(100);
        await locators.areaSelectionDropdownButton.click();
        await page
          .getByTestId('multi-tool-dropdown')
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'visible', timeout: 5000 });
        await page
          .getByTestId(toolType)
          .filter({ has: page.locator(':visible') })
          .first()
          .click();
        await page
          .getByTestId('multi-tool-dropdown')
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'detached', timeout: 5000 });
        return;
      }

      if (
        !(await this.isAreaSelectionToolActive()) &&
        !(await this.isAreaSelectionToolSelected(toolType))
      ) {
        await locators.areaSelectionDropdownButton.click();
        await page.waitForTimeout(100);
        await locators.areaSelectionDropdownButton.click();
        await page
          .getByTestId('multi-tool-dropdown')
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'visible', timeout: 5000 });
        await page
          .getByTestId(toolType)
          .filter({ has: page.locator(':visible') })
          .first()
          .click();
        await page
          .getByTestId('multi-tool-dropdown')
          .filter({ visible: true })
          .first()
          .waitFor({ state: 'detached', timeout: 5000 });
        return;
      }
    },

    // Set timeOut to zero if you are not expacting anything to be deleted
    // once button is pressed
    async erase({ timeout: timeout }: { timeout?: number } = {}) {
      await waitForRender(
        page,
        async () => {
          await locators.eraseButton.click();
        },
        timeout,
      );
    },

    async expandBondSelectionDropdown() {
      if (await locators.bondMultiToolSection.isVisible()) {
        return;
      }

      try {
        await page.waitForTimeout(200);
        await locators.bondSelectionDropdownExpandButton.click({
          force: true,
          timeout: bondToolbarActionTimeout,
        });
        await locators.bondMultiToolSection.waitFor({
          state: 'visible',
          timeout: bondToolbarActionTimeout,
        });
        return;
      } catch (error) {
        console.warn(
          "Bond Multi Tool Section didn't appeared after click in 5 seconds, trying alternative way...",
          error,
        );
      }

      if (await locators.bondMultiToolSection.isVisible()) {
        return;
      }

      // alternative way to open the dropdown (doesn't work on Macro mode)
      await pageObject.handTool();
      await locators.bondSelectionDropdownButton.click({
        force: true,
        timeout: bondToolbarActionTimeout,
      });
      await locators.bondSelectionDropdownButton.click({
        force: true,
        timeout: bondToolbarActionTimeout,
      });
      await locators.bondMultiToolSection.waitFor({
        state: 'visible',
        timeout: bondToolbarActionTimeout,
      });
    },

    async bondTool(bondTool: MacroBondTool | MicroBondTool) {
      if (
        (await pageObject.isBondToolActive()) &&
        (await pageObject.isBondToolSelected(bondTool))
      ) {
        return;
      }

      if (
        !(await pageObject.isBondToolActive()) &&
        (await pageObject.isBondToolSelected(bondTool))
      ) {
        await locators.bondSelectionDropdownButton.click();
        return;
      }

      let attempts = 0;
      let lastError: unknown;
      const maxAttempts = 5;
      const bondToolButton = locators.toolSelectionDropdownPanel
        .getByTestId(bondTool)
        .filter({ has: page.locator(':visible') })
        .first();
      while (attempts < maxAttempts) {
        try {
          await pageObject.expandBondSelectionDropdown();
          await locators.toolSelectionDropdownPanel.waitFor({
            state: 'visible',
            timeout: bondTypeButtonVisibleTimeout,
          });
          await bondToolButton.click({
            force: true,
            timeout: bondToolbarActionTimeout,
          });
          await locators.toolSelectionDropdownPanel.waitFor({
            state: 'hidden',
            timeout: 1000,
          });
          return;
        } catch (error) {
          attempts++;
          lastError = error;
          console.warn('Unable to click on the bond tool button, retrying...');
        }
      }

      throw new Error(
        `Unable to select bond tool "${bondTool}" after ${maxAttempts} attempts.`,
        { cause: lastError },
      );
    },

    async isAreaSelectionToolActive() {
      return !(await locators.areaSelectionDropdownButton.isVisible())
        ? false
        : (await locators.areaSelectionDropdownButton.getAttribute(
            'data-is-selected',
          )) === 'true';
    },

    async isAreaSelectionToolSelected(areaSelectionTool: SelectionToolType) {
      const ccc = await locators.areaSelectionDropdownButton
        .getByTestId(areaSelectionTool)
        .isVisible();
      return ccc;
    },

    async isBondToolActive() {
      return (await locators.bondSelectionDropdownButton.isVisible())
        ? (await locators.bondSelectionDropdownButton.getAttribute(
            'data-is-selected',
          )) === 'true'
        : false;
    },

    async isBondToolSelected(bondTool: MacroBondTool | MicroBondTool) {
      return locators.bondSelectionDropdownButton
        .getByTestId(bondTool)
        .isVisible();
    },
  };

  return pageObject;
};

export type CommonLeftToolbarType = ReturnType<typeof CommonLeftToolbar>;
