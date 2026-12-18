import { Page, Locator } from '@playwright/test';

type IndigoFunctionsPanelLocators = {
  group: Locator;
  expandButton: Locator;
  dropdown: Locator;
  dropdownButtons: Locator;
};

const AROMATIZE_BUTTON_TEST_ID = 'Aromatize button';
// Shared with the Copy dropdown, so only looked up inside `group.`
const DROPDOWN_TRIANGLE_TEST_ID = 'copy-button-dropdown-triangle';
const DROPDOWN_LIST_TEST_ID = 'selection-toolbar';

/**
 * Indigo functions group on the top toolbar. When the toolbar is narrow
 * (e.g. in popup mode) all button except Aromatize moves into a dropdown.
 */
export const IndigoFunctionsPanel = (page: Page) => {
  // Matches only the collapsed group; on a wide toolbar it finds nothing.
  const group = page
    .locator(
      `div:has(> [data-testid="${AROMATIZE_BUTTON_TEST_ID}"]):has(> [data-testid="${DROPDOWN_TRIANGLE_TEST_ID}"])`,
    )
    .filter({ visible: true });
  const dropdown = group.getByTestId(DROPDOWN_LIST_TEST_ID);

  const locators: IndigoFunctionsPanelLocators = {
    group,
    expandButton: group.getByTestId(DROPDOWN_TRIANGLE_TEST_ID),
    dropdown,
    dropdownButtons: dropdown.getByRole('button'),
  };

  return {
    ...locators,

    async isCollapsed(): Promise<boolean> {
      return locators.group.isVisible();
    },

    // No-op if the toolbar is not collapsed or the dropdown is already open.
    async expand() {
      if (!(await this.isCollapsed())) {
        return;
      }
      if (await locators.dropdown.isVisible()) {
        return;
      }
      await locators.expandButton.click();
      await locators.dropdown.waitFor({ state: 'visible' });
    },
  };
};

export type IndigoFunctionsPanelType = ReturnType<typeof IndigoFunctionsPanel>;
