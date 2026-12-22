import { test } from '@fixtures';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import {
  clickOnCanvas,
  copyFromCanvasToClipboardByKeyboard,
  cutFromCanvasToClipboardByKeyboard,
  MolFileFormat,
  openFileAndAddToCanvas,
  pasteFromClipboardToCanvasByKeyboard,
  takeEditorScreenshot,
  takeLeftToolbarScreenshot,
  waitForPageInit,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import {
  FileType,
  verifyFileExport,
} from '@utils/files/receiveFileComparisonData';

test.describe('R-Group', () => {
  test.beforeEach(async ({ page }) => {
    await waitForPageInit(page);
  });

  test('Icons and tooltips', async ({ page }) => {
    /* Test case: EPMLSOPKET-1555+EPMLSOPKET-1554
        Description: 'Ctrl+R' change tooltips. Correct icon of a tooltip is shown. Check all 3 values from drop-down list
    */
    await page.waitForSelector('.Ketcher-root');

    await page.keyboard.press('ControlOrMeta+r');
    await takeLeftToolbarScreenshot(page);

    await page.keyboard.press('ControlOrMeta+r');
    await takeLeftToolbarScreenshot(page);

    await page.keyboard.press('ControlOrMeta+r');
    await takeLeftToolbarScreenshot(page);
    await takeEditorScreenshot(page);
  });

  test('Copy and paste R-Group structure', async ({ page }) => {
    // IMPORTANT: R-group members are placed incorrectly in the screenshots because of the bug: https://github.com/epam/Indigo/issues/4116
    /*
  Test case: EPMLSOPKET-1671
  Description: All Rgroup members, Rgroup definition, occurence, brackets, 
  attachment points are rendered correctly in any structure drawing application.
  */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/r-group-with-allkind-attachment-points.mol',
    );
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 200, { from: 'pageTopLeft' });
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Cut and Paste R-Group structure', async ({ page }) => {
    // IMPORTANT: R-group members are placed incorrectly in the screenshot because of the bug: https://github.com/epam/Indigo/issues/4116
    /*
  Test case: EPMLSOPKET-1671
  Description: All Rgroup members, Rgroup definition, occurence, brackets, 
  attachment points are rendered correctly in any structure drawing application.
  */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/r-group-with-allkind-attachment-points.mol',
    );
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Save as .mol V2000 file with R-Group features', async ({ page }) => {
    // IMPORTANT: R-group members are placed incorrectly in expected file (Molfiles-V2000/r-group-with-allkind-attachment-points-expectedV2000.mol) and screenshot because of the bug: https://github.com/epam/Indigo/issues/4116
    /*
    Test case: EPMLSOPKET-1672
    Description: The file is saved as .mol V2000 file.
    */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/r-group-with-allkind-attachment-points.mol',
    );
    await verifyFileExport(
      page,
      'Molfiles-V2000/r-group-with-allkind-attachment-points-expectedV2000.mol',
      FileType.MOL,
      MolFileFormat.v2000,
    );
    await takeEditorScreenshot(page);
  });

  test('Save as .mol V3000 file with R-Group features', async ({ page }) => {
    // IMPORTANT: R-group members are placed incorrectly in expected file (Molfiles-V3000/r-group-with-allkind-attachment-points-expectedV3000.mol) and screenshot because of the bug: https://github.com/epam/Indigo/issues/4116
    /*
     * Test case: EPMLSOPKET-1672
     * Description: The file is saved as .mol V3000 file.
     */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/r-group-with-allkind-attachment-points.mol',
    );
    await verifyFileExport(
      page,
      'Molfiles-V3000/r-group-with-allkind-attachment-points-expectedV3000.mol',
      FileType.MOL,
      MolFileFormat.v3000,
    );
    await takeEditorScreenshot(page);
  });

  test('Open .smi file with R-Group features', async ({ page }) => {
    /*
    Test case: EPMLSOPKET-1673
    Description: The file is opened as .smi file.
    */
    await openFileAndAddToCanvas(
      page,
      'SMILES/r-group-with-allkind-attachment-points.smi',
    );
    await takeEditorScreenshot(page);
  });
});
