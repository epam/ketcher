import { Page, Locator } from '@playwright/test';

type IndigoFunctionsPanelLocators = {
  group: Locator;
  expandButton: Locator;
  dropdown: Locator;
  dropdownButtons: Locator;
};

const AROMATIZE_BUTTON_TEST_ID = 'Aromatize button';
// The Copy dropdown on the top toolbar uses the same test ids for its
// triangle and its list, so they are only ever looked up inside `group`.
const DROPDOWN_TRIANGLE_TEST_ID = 'copy-button-dropdown-triangle';
const DROPDOWN_LIST_TEST_ID = 'selection-toolbar';

/**
 * Indigo functions group on the Molecules top toolbar (Aromatize, Layout,
 * Clean Up, ...). When the toolbar is too narrow (for example in popup mode)
 * every Indigo button except Aromatize moves into a dropdown that opens with
 * the triangle next to Aromatize.
 */
export const IndigoFunctionsPanel = (page: Page) => {
  // The collapsed group is the only element that has both the Aromatize button
  // and the dropdown triangle as direct children. When the toolbar is wide
  // enough, the Aromatize button's parent is the toolbar itself, which does not
  // hold a triangle directly, so `group` matches nothing.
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

    /**
     * True when the Indigo buttons (except Aromatize) are folded into the
     * dropdown, whether it is open or not.
     */
    async isCollapsed(): Promise<boolean> {
      return locators.group.isVisible();
    },

    /**
     * Opens the dropdown with the Indigo buttons. Does nothing when the toolbar
     * is not collapsed or the dropdown is already open. The dropdown closes
     * after a click on any of its buttons, so call it before each of them.
     */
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
