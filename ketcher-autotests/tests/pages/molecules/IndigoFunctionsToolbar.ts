import { Page, Locator, expect } from '@playwright/test';
import { waitForSpinnerFinishedWork } from '@utils/common/loaders/waitForSpinnerFinishedWork/waitForSpinnerFinishedWork';
import { MiewDialog } from './canvas/MiewDialog';

type IndigoFunctionsToolbarLocators = {
  aromatizeButton: Locator;
  dearomatizeButton: Locator;
  layoutButton: Locator;
  cleanUpButton: Locator;
  calculateCIPButton: Locator;
  checkStructureButton: Locator;
  calculatedValuesButton: Locator;
  addRemoveExplicitHydrogensButton: Locator;
  ThreeDViewerButton: Locator;
};

export const IndigoFunctionsToolbar = (page: Page) => {
  const locators: IndigoFunctionsToolbarLocators = {
    aromatizeButton: page.getByTestId('Aromatize button'),
    dearomatizeButton: page.getByTestId('Dearomatize button'),
    layoutButton: page.getByTestId('Layout button'),
    cleanUpButton: page.getByTestId('Clean Up button'),
    calculateCIPButton: page.getByTestId('Calculate CIP button'),
    checkStructureButton: page.getByTestId('Check Structure button'),
    calculatedValuesButton: page.getByTestId('Calculated Values button'),
    addRemoveExplicitHydrogensButton: page.getByTestId(
      'Add/Remove explicit hydrogens button',
    ),
    ThreeDViewerButton: page.getByTestId('3D Viewer button'),
  };

  // When the top toolbar does not fit the editor (the popup does not), it
  // keeps Aromatize and folds the other buttons into a dropdown next to it
  const collapsedButtonsDropdownTriangle = locators.aromatizeButton.locator(
    'xpath=following-sibling::*[@data-testid="copy-button-dropdown-triangle"]',
  );

  async function expandCollapsedButtons() {
    if (await collapsedButtonsDropdownTriangle.isVisible()) {
      await collapsedButtonsDropdownTriangle.click();
    }
  }

  async function clickButton(button: Locator) {
    if (button !== locators.aromatizeButton) {
      await expandCollapsedButtons();
    }
    await button.click();
  }

  async function waitForIndigoToLoad() {
    await expect(locators.aromatizeButton).toBeVisible({ timeout: 10000 });
    await expect(locators.aromatizeButton).toBeEnabled({ timeout: 10000 });
  }

  return {
    ...locators,

    expandCollapsedButtons,

    async aromatize() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.aromatizeButton),
      );
    },

    async dearomatize() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.dearomatizeButton),
      );
    },

    async layout() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.layoutButton),
      );
    },

    async cleanUp() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.cleanUpButton),
      );
    },

    async calculateCIP() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.calculateCIPButton),
      );
    },

    async checkStructure() {
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.checkStructureButton),
      );
    },

    async calculatedValues() {
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.calculatedValuesButton),
      );
    },

    async addRemoveExplicitHydrogens() {
      await waitForIndigoToLoad();
      await waitForSpinnerFinishedWork(
        page,
        async () =>
          await clickButton(locators.addRemoveExplicitHydrogensButton),
      );
    },

    async threeDViewer({
      waitForApplyButtonIsEnabled = true,
    }: { waitForApplyButtonIsEnabled?: boolean } = {}) {
      await waitForSpinnerFinishedWork(
        page,
        async () => await clickButton(locators.ThreeDViewerButton),
      );
      if (waitForApplyButtonIsEnabled) {
        await expect(MiewDialog(page).applyButton).toBeEnabled();
      }
    },
  };
};

export type IndigoFunctionsToolbarType = ReturnType<
  typeof IndigoFunctionsToolbar
>;
