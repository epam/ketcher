import { Page, Locator } from '@playwright/test';

type ClosableExamplePageLocators = {
  showEmptyButton: Locator;
  showMoleculeButton: Locator;
  hideButton: Locator;
};

/**
 * The host buttons of the example application's /closable page
 * (example/src/ClosableApp.tsx), which mounts and unmounts the Editor.
 * The buttons have no data-testid: they belong to the example host, not to
 * Ketcher, so they are found by role and name.
 */
export const ClosableExamplePage = (page: Page) => {
  const locators: ClosableExamplePageLocators = {
    showEmptyButton: page.getByRole('button', { name: 'Show empty' }),
    showMoleculeButton: page.getByRole('button', { name: 'Show molecule' }),
    hideButton: page.getByRole('button', { name: 'Hide' }),
  };

  return {
    ...locators,

    async showEmpty() {
      await locators.showEmptyButton.click();
    },

    async showMolecule() {
      await locators.showMoleculeButton.click();
    },

    async hide() {
      await locators.hideButton.click();
      await locators.showEmptyButton.waitFor({ state: 'visible' });
    },
  };
};
