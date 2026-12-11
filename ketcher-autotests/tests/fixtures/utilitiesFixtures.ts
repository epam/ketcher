/* eslint-disable no-empty-pattern */
import { Page } from '@playwright/test';
import { test as base } from './coreFixtures';
import { resetClipboard } from '@utils/common/helpers';
import { waitForPageInit } from '@utils/common/loaders/waitForPageInit';
import { resetZoomLevelToDefault } from '@utils/keyboard';
import { resetSettingsValuesToDefault } from '@tests/pages/molecules/canvas/SettingsDialog';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';

export const test = base.extend<{
  clearLocalStorage: (page: Page, layout?: LayoutMode) => Promise<void>;
  resetClipboard: (page: Page) => Promise<void>;
  resetZoomLevelToDefault: (page: Page) => Promise<void>;
  resetSettingsValuesToDefault: (page: Page) => Promise<void>;
}>({
  clearLocalStorage: async ({}, use) => {
    await use(async (page, layout) => {
      const clearedLibraryUpdates = await page.evaluate(() => {
        const settings = localStorage.getItem('ketcher_editor_saved_settings');
        localStorage.clear();
        if (!settings) return false;
        try {
          return Boolean(JSON.parse(settings)?.monomerLibraryUpdates?.length);
        } catch {
          return false;
        }
      });
      if (clearedLibraryUpdates) {
        // The live editor still holds the library entries removed from storage.
        await waitForPageInit(page);
        if (layout) {
          await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(layout);
        }
      }
    });
  },

  resetClipboard: async ({}, use) => {
    await use(resetClipboard);
  },

  resetZoomLevelToDefault: async ({}, use) => {
    await use(resetZoomLevelToDefault);
  },

  resetSettingsValuesToDefault: async ({}, use) => {
    await use(resetSettingsValuesToDefault);
  },
});
