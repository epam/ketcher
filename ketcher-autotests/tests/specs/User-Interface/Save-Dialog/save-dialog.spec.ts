import { type Page } from '@playwright/test';
import { expect, test } from '@fixtures';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { SaveStructureDialog } from '@tests/pages/common/SaveStructureDialog';
import { RingButton } from '@tests/pages/constants/ringButton/Constants';
import { BottomToolbar } from '@tests/pages/molecules/BottomToolbar';
import { clickInTheMiddleOfTheCanvas, waitForPageInit } from '@utils';

const expectFormatOptionInFullscreen = async (
  page: Page,
  optionTestId: string,
) => {
  const option = page.getByTestId(optionTestId);
  await expect(option).toBeVisible();
  await expect(
    option.evaluate((element) =>
      Boolean(document.fullscreenElement?.contains(element)),
    ),
  ).resolves.toBe(true);
};

test.describe('Save dialog dropdown', () => {
  test.beforeEach(async ({ page }) => {
    await waitForPageInit(page);
  });

  test('should render opened file format dropdown when the closed dropdown is clicked', async ({
    page,
  }) => {
    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickInTheMiddleOfTheCanvas(page);
    await page.keyboard.press('ControlOrMeta+s');
    await SaveStructureDialog(page).fileFormatDropdownList.click();
    expect(page.getByText('InChIKey')).toBeTruthy();
  });

  test('should display the molecules format dropdown in fullscreen mode', async ({
    page,
  }) => {
    await CommonTopRightToolbar(page).fullScreen();
    await expect
      .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
      .toBe(true);
    await CommonTopLeftToolbar(page).saveFile();
    await SaveStructureDialog(page).fileFormatDropdownList.click();
    await expectFormatOptionInFullscreen(page, 'Daylight SMILES-option');
  });

  test('should display the macromolecules format dropdown in fullscreen mode', async ({
    page,
  }) => {
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopRightToolbar(page).fullScreen();
    await expect
      .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
      .toBe(true);
    await CommonTopLeftToolbar(page).saveFile();
    await SaveStructureDialog(page).fileFormatDropdownList.click();
    await expectFormatOptionInFullscreen(page, 'Ket Format-option');
  });
});
