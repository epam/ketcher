import { test as utils } from '../utilitiesFixtures';
import { test as pageObjects } from '../commonPageObjectFixtures';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';
import { mergeTests, Page } from '@playwright/test';
import { NotificationBannerOnMacro } from '@tests/pages/macromolecules/canvas/NotificationBannerOnMacro';
import { ErrorMessageDialog } from '@tests/pages/common/ErrorMessageDialog';
import { SettingsDialog } from '@tests/pages/molecules/canvas/SettingsDialog';

export const test = mergeTests(utils, pageObjects).extend<
  { FlexCanvas: void },
  { initFlexCanvas: () => Promise<Page> }
>({
  FlexCanvas: async (
    {
      ketcher,
      CommonTopRightToolbar,
      CommonTopLeftToolbar,
      resetZoomLevelToDefault,
      clearLocalStorage,
      resetClipboard,
    },
    use,
  ) => {
    const page = ketcher.page as Page;
    await page.keyboard.press('Escape');
    if (await SettingsDialog(page).window.isVisible()) {
      await SettingsDialog(page).close();
    }
    if (await ErrorMessageDialog(page).isVisible()) {
      await ErrorMessageDialog(page).close();
    }
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
    await CommonTopLeftToolbar(page).clearCanvas();
    const banner = NotificationBannerOnMacro(page);
    while (await banner.isVisible()) {
      await banner.waitForBecomeHidden();
    }
    await resetZoomLevelToDefault(page);
    await clearLocalStorage(page);
    await resetClipboard(page);
    await use();
  },
  initFlexCanvas: [
    async ({ createPage, CommonTopRightToolbar }, use) => {
      await use(async () => {
        const page = await createPage();
        await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
          LayoutMode.Flex,
        );
        return page;
      });
    },
    { scope: 'worker', auto: true },
  ],
});
