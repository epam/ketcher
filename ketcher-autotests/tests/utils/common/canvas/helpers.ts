import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { ClickTarget } from '@tests/pages/constants/contextMenu/Constants';
import type { Page } from '@playwright/test';
import { waitForRender } from '../loaders';

export async function erase(page: Page, target: ClickTarget) {
  await CommonLeftToolbar(page).erase({ timeout: 0 });
  await waitForRender(page, async () => {
    if ('x' in target && 'y' in target) {
      await page.mouse.click(target.x, target.y);
    } else {
      await target.click({ force: true });
    }
  });
}
