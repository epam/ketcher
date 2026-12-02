import { Page, Locator } from '@playwright/test';
import { waitForRender } from '@utils/common/loaders/waitForRender';
import { waitForCanvasModeSwitch } from '@utils/common/loaders';
import { Mode } from '../constants/commonTopRightToolbar/Constants';
import { LayoutMode } from '../constants/macromoleculesTopToolbar/Constants';
import { MacromoleculesTopToolbar } from '../macromolecules/MacromoleculesTopToolbar';
import { hideRuler } from '@utils/canvas/ruler/helpers';
import { getCanvasByMode } from '@utils/canvas/canvasLocators';

type CommonTopRightToolbarLocators = {
  ketcherModeSwitcherCombobox: Locator;
  fullScreenButton: Locator;
  helpButton: Locator;
  aboutButton: Locator;
  zoomSelector: Locator;
};

type ZoomDropdownLocators = {
  zoomValueEditbox: Locator;
  zoomOutButton: Locator;
  zoomInButton: Locator;
  zoomDefaultButton: Locator;
};

type TurnOnMacromoleculesEditorOptions = {
  disableChainLengthRuler?: boolean;
  disableAutozoom?: boolean;
  enableFlexMode?: boolean;
};

export const CommonTopRightToolbar = (page: Page) => {
  const locators: CommonTopRightToolbarLocators = {
    ketcherModeSwitcherCombobox: page
      .getByTestId('polymer-toggler')
      .filter({ has: page.locator(':visible') }),
    fullScreenButton: page
      .getByTestId('fullscreen-mode-button')
      .filter({ has: page.locator(':visible') }),
    helpButton: page
      .getByTestId('help-button')
      .filter({ has: page.locator(':visible') }),
    aboutButton: page
      .getByTestId('about-button')
      .filter({ has: page.locator(':visible') }),
    zoomSelector: page
      .getByTestId('zoom-selector')
      .filter({ has: page.locator(':visible') }),
  };

  const zoomLocators: ZoomDropdownLocators = {
    zoomValueEditbox: page.getByTestId('zoom-value'),
    zoomOutButton: page.getByTestId('zoom-out'),
    zoomInButton: page.getByTestId('zoom-in'),
    zoomDefaultButton: page.getByTestId('zoom-default'),
  };

  const waitForModeMenuToClose = (option: Locator) =>
    // The invisible backdrop can still intercept clicks during the exit animation.
    page
      .locator('.MuiPopover-root')
      .filter({ has: option })
      .waitFor({ state: 'hidden' });

  return {
    ...locators,
    ...zoomLocators,

    async help() {
      await locators.helpButton.click();
    },

    async about() {
      await locators.aboutButton.click();
    },

    async fullScreen() {
      await locators.fullScreenButton.click();
    },

    async setZoomInputValue(value: string) {
      await locators.zoomSelector.click();
      await zoomLocators.zoomValueEditbox.fill(value);
      await waitForRender(page, async () => {
        await page.keyboard.press('Enter');
      });
      await locators.zoomSelector.click({ force: true, delay: 100 });
      await zoomLocators.zoomOutButton.waitFor({ state: 'detached' });
    },

    async selectZoomOutTool(count = 1) {
      await locators.zoomSelector.click();
      for (let i = 0; i < count; i++) {
        await waitForRender(page, async () => {
          await zoomLocators.zoomOutButton.click();
        });
      }
      await locators.zoomSelector.click({ force: true });
      await zoomLocators.zoomOutButton.waitFor({ state: 'detached' });
    },

    async selectZoomInTool(count = 1) {
      await locators.zoomSelector.click();
      for (let i = 0; i < count; i++) {
        await waitForRender(page, async () => {
          await zoomLocators.zoomInButton.click();
        });
      }
      await locators.zoomSelector.click({ force: true });
      await zoomLocators.zoomInButton.waitFor({ state: 'detached' });
    },

    async resetZoom() {
      await locators.zoomSelector.click();
      await waitForRender(page, async () => {
        await zoomLocators.zoomDefaultButton.click();
      });
      await locators.zoomSelector.click({ force: true });
      await zoomLocators.zoomDefaultButton.waitFor({ state: 'detached' });
    },

    async turnOnMacromoleculesEditor(
      layoutMode?: LayoutMode,
      options?: TurnOnMacromoleculesEditorOptions,
    ) {
      const { disableChainLengthRuler = true, disableAutozoom = true } =
        options ?? {};

      if (disableChainLengthRuler) {
        await hideRuler(page);
      }
      const switcher = locators.ketcherModeSwitcherCombobox;
      const macroOption = page.getByTestId(Mode.Macromolecules);
      const macromoleculesCanvas = getCanvasByMode(page, 'macromolecules');

      if (!(await macromoleculesCanvas.isVisible())) {
        await switcher.waitFor({ state: 'visible' });
        const ketcherId = await switcher.evaluate(
          (element) =>
            element.closest<HTMLElement>('[data-ketcher-editor]')?.dataset
              .ketcherId,
        );
        if (!ketcherId) {
          throw new Error('Cannot identify the active Ketcher editor.');
        }

        await waitForCanvasModeSwitch(
          page,
          async () => {
            await switcher.click();
            await macroOption.waitFor({ state: 'visible' });
            await macroOption.click();
          },
          'macromolecules',
          ketcherId,
        );
        await waitForModeMenuToClose(macroOption);
      }

      await MacromoleculesTopToolbar(
        page,
      ).switchLayoutModeDropdownButton.waitFor({ state: 'visible' });

      if (layoutMode) {
        await MacromoleculesTopToolbar(page).selectLayoutModeTool(layoutMode);
      }

      if (disableAutozoom) {
        await page.evaluate(() => {
          // Temporary solution to disable autozoom for the macro editor in e2e tests
          globalThis.window._ketcher_isAutozoomDisabled = true;
        });
      }
    },

    // Unlike turnOn*Editor, clicks the option even when the mode is active
    async selectModeOption(mode: Mode) {
      const option = page.getByTestId(mode);
      await locators.ketcherModeSwitcherCombobox.click();
      await option.click();
      await option.waitFor({ state: 'hidden' });
    },

    async turnOnMicromoleculesEditor() {
      const switcher = locators.ketcherModeSwitcherCombobox;
      const microOption = page.getByTestId(Mode.Molecules);
      const moleculesCanvas = getCanvasByMode(page, 'molecules');

      if (!(await moleculesCanvas.isVisible())) {
        await switcher.waitFor({ state: 'visible' });
        const ketcherId = await switcher.evaluate(
          (element) =>
            element.closest<HTMLElement>('[data-ketcher-editor]')?.dataset
              .ketcherId,
        );
        if (!ketcherId) {
          throw new Error('Cannot identify the active Ketcher editor.');
        }

        await waitForCanvasModeSwitch(
          page,
          async () => {
            await switcher.click();
            await microOption.waitFor({ state: 'visible' });
            await microOption.click();
          },
          'molecules',
          ketcherId,
        );
        await waitForModeMenuToClose(microOption);
      }
    },
  };
};

export type CommonTopRightToolbarType = ReturnType<
  typeof CommonTopRightToolbar
>;
