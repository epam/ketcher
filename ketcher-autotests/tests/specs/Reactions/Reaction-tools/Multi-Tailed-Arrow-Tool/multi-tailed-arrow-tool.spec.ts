import { test, expect, Page } from '@fixtures';
import type { KetFileImageNode, KetFileMultitailArrowNode } from 'ketcher-core';
import {
  clickInTheMiddleOfTheCanvas,
  clickOnCanvas,
  copyFromCanvasToClipboardByKeyboard,
  cutFromCanvasToClipboardByKeyboard,
  dragMouseTo,
  getKet,
  moveMouseAway,
  openFile,
  openFileAndAddToCanvas,
  openFileAndAddToCanvasAsNewProject,
  openImageAndAddToCanvas,
  pasteFromClipboardToCanvasByKeyboard,
  selectPartOfMolecules,
  takeEditorScreenshot,
  takeLeftToolbarScreenshot,
  getCoordinatesOfTheMiddleOfTheScreen,
  pasteFromClipboardAndAddToCanvas,
  pasteFromClipboardAndOpenAsNewProject,
  readFileContent,
  copyContentToClipboard,
  deleteByKeyboardOnCanvas,
  ArrowType,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import {
  FileType,
  verifyFileExport,
  verifyPNGExport,
  verifySVGExport,
} from '@utils/files/receiveFileComparisonData';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import { PasteFromClipboardDialog } from '@tests/pages/common/PasteFromClipboardDialog';
import { SaveStructureDialog } from '@tests/pages/common/SaveStructureDialog';
import { MoleculesFileFormatType } from '@tests/pages/constants/fileFormats/microFileFormats';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { ArrowTool } from '@tests/pages/constants/arrowSelectionTool/Constants';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import { BottomToolbar } from '@tests/pages/molecules/BottomToolbar';
import { RingButton } from '@tests/pages/constants/ringButton/Constants';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { MultiTailedArrowOption } from '@tests/pages/constants/contextMenu/Constants';
import { CalculatedValuesDialog } from '@tests/pages/molecules/canvas/CalculatedValuesDialog';
import { StructureCheckDialog } from '@tests/pages/molecules/canvas/StructureCheckDialog';
import { StructureLibraryDialog } from '@tests/pages/molecules/canvas/StructureLibraryDialog';
import { TemplateLibraryTab } from '@tests/pages/constants/structureLibraryDialog/Constants';
import { TemplateEditDialog } from '@tests/pages/molecules/canvas/TemplateEditDialog';
import { ErrorMessageDialog } from '@tests/pages/common/ErrorMessageDialog';
import { OpenStructureDialog } from '@tests/pages/common/OpenStructureDialog';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getArrowLocator } from '@utils/canvas/arrow-signes/getArrowLocator';
import { MultiTailedArrow } from '@tests/pages/common/canvas/MultiTailedArrow';
import { erase } from '@utils/common/canvas/helpers';

test.describe('Multi-Tailed Arrow Tool', () => {
  let page: Page;
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });
  test.afterAll(async ({ closePage }) => {
    await closePage();
  });
  test.beforeEach(async ({ MoleculesCanvas: _ }) => {});
  test.afterEach(async () => {
    if (await ErrorMessageDialog(page).isVisible()) {
      await ErrorMessageDialog(page).close();
    }
    if (await OpenStructureDialog(page).window.isVisible()) {
      await OpenStructureDialog(page).closeWindow();
    }
    if (await SaveStructureDialog(page).window.isVisible()) {
      await SaveStructureDialog(page).closeWindow();
    }
  });

  test('Verify that default Multi-Tailed Arrow with two tails can be saved to .ket file with correct coordinates of spine, tails and head', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Default Multi-Tailed Arrow with two tails saved to .ket file with correct coordinates of spine, tails and head
     * and after that loaded from .ket file and added to selected place on Canvas with the same parameters.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);

    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-to-compare.ket',
      FileType.KET,
    );
  });

  test('Verify that 3 different Multi-Tailed Arrows can be saved together to .ket file with correct coordinates of spines, tails and heads', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows saved together to .ket file with correct coordinates of spines, tails and heads
     * and after that loaded from .ket file and added to selected place on Canvas with the same parameters and positions.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );

    await verifyFileExport(
      page,
      'KET/three-different-multi-tail-arrows-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that 3 different Multi-Tailed Arrows with different elements can be saved together to .ket file with the correct coordinates of spines, tails and heads', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows with different elements saved together to .ket file with the correct coordinates of spines,
     * tails and heads, after that loaded from .ket file and added to selected place on Canvas with the same parameters and positions.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows-with-elements.ket',
    );

    await verifyFileExport(
      page,
      'KET/three-different-multi-tail-arrows-with-elements-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that Multi-Tailed Arrows with different elements together can be added to selected place on Canvas from 2 different .ket files', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Multi-Tailed Arrows with different elements together added to selected place on Canvas from 2 different .ket files
     * and they are on the correct positions to each other and they saved together to .ket file with correct parameters.
     */
    await openFileAndAddToCanvas(
      page,
      'KET/three-different-multi-tail-arrows-with-elements.ket',
    );
    const { x, y } = await getCoordinatesOfTheMiddleOfTheScreen(page);
    await openFileAndAddToCanvas(
      page,
      'KET/three-different-multi-tail-arrows.ket',
      200 - x,
      300 - y,
    );
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-from-two-different-files-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that 15 Multi-Tailed Arrows with 80 images of allowed format (PNG, SVG) and 50 structures can be saved together to .ket file', async () => {
    test.setTimeout(90000);
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: 15 Multi-Tailed Arrows with 80 images of allowed format (PNG, SVG) and 50 structures saved together to .ket file,
     * after that loaded from .ket file and added to selected place on Canvas with correct position and layer level.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-15-with-images-png-svg-80-with-structures-50.ket',
    );

    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-15-with-images-png-svg-80-with-structures-50-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that Multi-Tailed Arrow with minimal sizes can be loaded without errors (spine - 0.01, tail - 0.01, head - 0.01), its a minimal size', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Multi-Tailed Arrow with minimal sizes can be loaded without errors (minimal sizes: spine - 0.01
     * (can't check because of distance between head and top/bottom tail), tail - 0.01, head - 0.01, distance between tails - 0.01,
     * distance between head and top/bottom tail - 0.01) and head, spine and tails can be changed to bigger size.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-minimal.ket',
    );
    await takeEditorScreenshot(page);
  });

  const testConfigs = [
    {
      description:
        'Multi-Tailed Arrow with corrupted fields (type, head, spine, tails) cannot be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-invalid-type.ket',
      detailedDescription: `Multi-Tailed Arrow with corrupted fields (type, head, spine, tails) can't be added from KET file to Canvas and error message 
      is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Verify that Multi-Tailed Arrow with minimal sizes for UI can be loaded without errors',
      file: 'KET/multi-tailed-arrow-minimal-on-ui.ket',
      detailedDescription: `Verify that Multi-Tailed Arrow with minimal sizes for UI can be loaded without errors 
      (minimal sizes: spine - 0.5, tail - 0.4, head - 0.5, distance between tails - 0.35, distance between head and top/bottom tail - 0.15)`,
    },
    {
      description:
        'Multi-Tailed Arrow with spine less than 0.01 cannot be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-invalid-spine-0.009.ket',
      detailedDescription: `Multi-Tailed Arrow with spine less than 0.01 can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow cannot be added from KET file if y1-coordinate is less than y2-coordinate of spine',
      file: 'KET/multi-tailed-arrow-invalid-spine-y1-y2.ket',
      detailedDescription: `Multi-Tailed Arrow can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON." 
      if y1-coordinate is less than y2-coordinate of spine.`,
    },
    {
      description:
        'Multi-Tailed Arrow with different x-coordinates of spine cannot be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-invalid-spine-not-equal-x.ket',
      detailedDescription: `Multi-Tailed Arrow with different x-coordinates of spine can't be added from KET file to Canvas and error message 
      is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow with head less than 0.01 cannot be added from KET file to Canvas  - no longer applicable since 0.01 is the new limit',
      file: 'KET/multi-tailed-arrow-invalid-head-0.009.ket',
      detailedDescription: `Multi-Tailed Arrow with head less than 0.01 can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow with head positioned less than 0.01 to top tail cannot be added from KET file - no longer applicable since 0.01 is the new limit',
      file: 'KET/multi-tailed-arrow-head-position-0.01.ket',
      detailedDescription: `Multi-Tailed Arrow with head is positioned less than 0.011 to top tail can't be added from KET file to Canvas and error message 
      is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Verify that Multi-Tailed Arrow with head thats positioned at 0.01 to bottom tail can be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-head-position-0.49.ket',
      detailedDescription: `Multi-Tailed Arrow with head that's positioned at 0.01 to bottom tail can be added from KET file to Canvas`,
    },
    {
      description:
        'Verify that Multi-Tailed Arrow with head thats positioned less then 0.01 to bottom tail cant be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-invalid-head-position-0.009.ket',
      detailedDescription: `Multi-Tailed Arrow with head that's positioned less then 0.01 to bottom tail can't be added from KET file to Canvas
       and error message is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Verify that Multi-Tailed Arrow with head thats out of spine cant be added from KET file to Canvas and error message is displayed',
      file: 'KET/multi-tailed-arrow-invalid-head-out-of-spine.ket',
      detailedDescription: `Verify that Multi-Tailed Arrow with head that's out of spine can't be added from KET file to Canvas 
      and error message is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow with tail less than 0.01 cannot be added from KET file to Canvas - no longer applicable since 0.01 is the new limit',
      file: 'KET/multi-tailed-arrow-invalid-tails-0.009.ket',
      detailedDescription: `Multi-Tailed Arrow with tail less than 0.01 can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow with tail distance less than 0.01 cannot be added from KET file to Canvas - no longer applicable since 0.01 is the new limit',
      file: 'KET/multi-tailed-arrow-invalid-tails-distance.ket',
      detailedDescription: `Multi-Tailed Arrow with tail distance less than 0.01 can't be added from KET file to Canvas and error message 
      is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Multi-Tailed Arrow with different lengths of tails cannot be added from KET file to Canvas',
      file: 'KET/multi-tailed-arrow-invalid-tails-different-length.ket',
      detailedDescription: `Multi-Tailed Arrow with different length of tails can't be added from KET file to Canvas and error message 
      is displayed - "Cannot deserialize input JSON."`,
    },
    {
      description:
        'Verify that Multi-Tailed Arrow with tail distance less = 0.01 can be added from KET file to Canvas and head, spine and tails can be changed to bigger size',
      file: 'KET/multi-tailed-arrow-4-tails-minimal-distance.ket',
      detailedDescription: `Multi-Tailed Arrow with tail distance less = 0.01 can be added from KET file to Canvas 
      and head, spine and tails can be changed to bigger size`,
    },
    {
      description:
        'Multi-Tailed Arrow cannot be added from KET file if y-coordinates of top and bottom tails are not equal to spine',
      file: 'KET/multi-tailed-arrow-invalid-tails-y-not-equal-spine.ket',
      detailedDescription: `Multi-Tailed Arrow can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON." 
      if y-coordinates of top and bottom tails are not equal to y-coordinates of spine.`,
    },
    {
      description:
        'Multi-Tailed Arrow cannot be added from KET file if y-coordinates of some tails are out of spine',
      file: 'KET/multi-tailed-arrow-invalid-tails-out-of-spine.ket',
      detailedDescription: `Multi-Tailed Arrow can't be added from KET file to Canvas and error message is displayed - "Cannot deserialize input JSON." 
      if y-coordinates of some tails are out of y-coordinates of spine.`,
    },
  ];

  for (const { description, file } of testConfigs) {
    test(`Verify that ${description}`, async () => {
      /**
       * Test case: https://github.com/epam/ketcher/issues/5104
       * Description: ${detailedDescription}
       */
      await CommonTopLeftToolbar(page).openFile();
      await openFile(page, file);
      await PasteFromClipboardDialog(page).addToCanvasButton.click();

      await takeEditorScreenshot(page);
    });
  }

  test('Verify that 3 different Multi-Tailed Arrows are copied from .ket format and added to selected place on Canvas using "PASTE FROM CLIPBOARD - Add to Canvas"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows are copied from .ket format and added to selected place on Canvas
     * with correct positions and parameters using "PASTE FROM CLIPBOARD - Add to Canvas"
     */
    const fileContent = await readFileContent(
      'KET/three-different-multi-tail-arrows.ket',
    );
    await pasteFromClipboardAndAddToCanvas(page, fileContent);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Verify that 3 different Multi-Tailed Arrows are copied from .ket format and added to the center of Canvas using "PASTE FROM CLIPBOARD - Open as New Project"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows are copied from .ket format and added to the center of Canvas using "PASTE FROM CLIPBOARD - Open as New Project"
     */
    const fileContent = await readFileContent(
      'KET/three-different-multi-tail-arrows.ket',
    );
    await pasteFromClipboardAndOpenAsNewProject(page, fileContent);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Verify that 3 different Multi-Tailed Arrows are copied from .ket format and added from clipboard directly to selected place on Canvas', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows are copied from .ket format and added from clipboard directly to selected place on Canvas
     * with correct positions and sizes of spines, tails and heads
     */
    const fileContent = await readFileContent(
      'KET/three-different-multi-tail-arrows.ket',
    );
    await copyContentToClipboard(page, fileContent);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Verify that Multi-Tailed Arrow is correctly displayed in .ket format in Open Structure Preview', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Multi-Tailed Arrow is correctly displayed in .ket format in Open Structure Preview.
     */
    await CommonTopLeftToolbar(page).openFile();
    await openFile(page, 'KET/multi-tailed-arrow-to-compare.ket');
    await takeEditorScreenshot(page);
  });

  test('Verify that Multi-Tailed Arrow is correctly displayed in .ket format in Save Structure Preview', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Multi-Tailed Arrow is correctly displayed in .ket format in Save Structure Preview.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonTopLeftToolbar(page).saveFile();
    await SaveStructureDialog(page).chooseFileFormat(
      MoleculesFileFormatType.KetFormat,
    );
    await takeEditorScreenshot(page);
    await SaveStructureDialog(page).cancel();
  });

  test('Verify that 3 different Multi-Tailed Arrows can be zoomed in/out (20, 400, 100) after adding to Canvas from .ket file', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Three different Multi-Tailed Arrows zoomed in/out (20, 400, 100) after adding to Canvas from .ket file
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).setZoomInputValue('20');
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).setZoomInputValue('400');
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).setZoomInputValue('100');
    await takeEditorScreenshot(page);
  });

  test('Verify that action of adding to Canvas of Multi-Tailed Arrows from .ket file can be Undo/Redo', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5104
     * Description: Action of adding to Canvas of Multi-Tailed Arrows from .ket file and Undo/Redo.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Click on Arrows tool on left toolbar and verify that "Multi-Tailed Arrow Tool" icon is the latest in row', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Click on Arrows tool on left toolbar and verify that "Multi-Tailed Arrow Tool" icon is the latest in row, it's clickable and
     * after clicking it displays with filling, after clicking on another tool or esc, the icon selection with filling is removed and "Arrow Open Angle Tool"
     * is displayed without filling.
     */
    await LeftToolbar(page).expandArrowToolsDropdown();
    await takeEditorScreenshot(page);
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await takeLeftToolbarScreenshot(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await takeLeftToolbarScreenshot(page);
  });

  test('Verify that Multi-Tailed Arrows can be zoomed in/out (20, 400, 100) after adding to Canvas using zoom buttons', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Multi-Tailed Arrows zoomed in/out (20, 400, 100) after adding to Canvas using zoom buttons
     */
    test.slow();
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).selectZoomOutTool(8);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).selectZoomInTool(19);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopRightToolbar(page).resetZoom();
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Verify that action of adding to Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool" button can be Undo/Redo', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Action of adding to Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool" button and Undo/Redo.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that loaded from .ket file and added to selected place on Canvas 3 different Multi-Tailed Arrows can be deleted using "Clear Canvas" (or Ctrl+Delete)', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Loaded from .ket file and added to selected place on Canvas 3 different Multi-Tailed Arrows deleted using "Clear Canvas" (or Ctrl+Delete)
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await takeEditorScreenshot(page);
  });

  test('Verify that adding to selected place on Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool" can be deleted using "Clear Canvas" (or Ctrl+Delete)', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Adding to selected place on Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool" deleted using "Clear Canvas" (or Ctrl+Delete)
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await takeEditorScreenshot(page);
  });

  test('Verify that loaded from .ket file and added to selected place on Canvas 3 different Multi-Tailed Arrows can be deleted using "Erase"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Loaded from .ket file and added to selected place on Canvas 3 different Multi-Tailed Arrows
     * deleted using "Erase" (or Delete, Backspace buttons)
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await CommonLeftToolbar(page).erase();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await deleteByKeyboardOnCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await page.keyboard.press('Backspace');
    await takeEditorScreenshot(page);
  });

  test('Verify that adding to selected place on Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool" can be deleted using "Erase" (or Delete, Backspace buttons)', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Adding to selected place on Canvas Multi-Tailed Arrows using "Multi-Tailed Arrow Tool"
     * deleted using "Erase" (or Delete, Backspace buttons)
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await CommonLeftToolbar(page).erase();
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await deleteByKeyboardOnCanvas(page);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await page.keyboard.press('Backspace');
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for 3 different Multi-Tailed Arrows loaded from KET when other elements are on Canvas ', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for 3 different Multi-Tailed Arrows
     * loaded from KET when other elements are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-multi-tail-arrows-and-rings.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for 3 different Multi-Tailed Arrows loaded from KET when other elements are on Canvas ', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for 3 different Multi-Tailed Arrows
     * loaded from KET when other elements are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-multi-tail-arrows-and-rings.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for elements when Multi-Tailed Arrows loaded from KET are on Canvas', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for elements when Multi-Tailed Arrows loaded from KET are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/rings-with-multi-tailed-arrows.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for elements when Multi-Tailed Arrows loaded from KET are on Canvas', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for elements when Multi-Tailed Arrows loaded from KET are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/rings-with-multi-tailed-arrows.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for elements with Multi-Tailed Arrows loaded from KET together', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for elements with Multi-Tailed Arrows loaded from KET together
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/rings-with-multi-tailed-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for elements with Multi-Tailed Arrows loaded from KET together', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for elements with Multi-Tailed Arrows loaded from KET together
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/rings-with-multi-tailed-arrows.ket',
    );
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Multi-Tailed Arrow with default size (spine-2.5, tail-0.4, head-0.8) can be added to selected places on Canvas using "Multi-Tailed Arrow Tool"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Multi-Tailed Arrow with default size (spine-2.5, tail-0.4, head-0.8) added to selected places on Canvas
     * using "Multi-Tailed Arrow Tool" and saved to .ket file with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });

    await verifyFileExport(
      page,
      'KET/reaction-arrow-multitail-to-compare.ket',
      FileType.KET,
    );
  });

  test('Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) can be added to different places on Canvas one by one using "Multi-Tailed Arrow Tool"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) added to different selected places on Canvas
     * one by one using "Multi-Tailed Arrow Tool" and saved together to .ket file with the correct coordinates of spines, tails and heads.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });

    await verifyFileExport(
      page,
      'KET/three-reaction-arrow-multitail-to-compare.ket',
      FileType.KET,
    );
  });

  test('Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) can be added to different places on Canvas (with previously added elements)', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) added to different selected places on Canvas (with previously added elements)
     * one by one using "Multi-Tailed Arrow Tool" button and they saved together to .ket file with the correct coordinates of spines, tails and heads.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-benzene-rings.ket',
    );
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });

    await verifyFileExport(
      page,
      'KET/benzene-rings-and-three-reaction-arrow-multitail-to-compare.ket',
      FileType.KET,
    );
  });

  test('Verify that Copy/Paste actions for Multi-Tailed Arrows loaded from KET can be Undo/Redo when other elements are on Canvas', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Copy/Paste actions for Multi-Tailed Arrows loaded from KET Undo/Redo when other elements are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-multi-tail-arrows-and-rings.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut/Paste actions for Multi-Tailed Arrows loaded from KET can be Undo/Redo when other elements are on Canvas', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Cut/Paste actions for Multi-Tailed Arrows loaded from KET Undo/Redo when other elements are on Canvas
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-multi-tail-arrows-and-rings.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for default Multi-Tailed Arrow added by Tool', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for default Multi-Tailed Arrow added by Tool
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await selectAllStructuresOnCanvas(page);
    await takeEditorScreenshot(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for default Multi-Tailed Arrow added by Tool', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for default Multi-Tailed Arrow added by Tool
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await selectAllStructuresOnCanvas(page);
    await takeEditorScreenshot(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that Multi-Tailed Arrows can not be saved to template - "Save to Template" button is disabled', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5055
     * Description: Multi-Tailed Arrows can't be saved to template - "Save to Template" button is disabled
     */
    const saveToTemplatesButton =
      SaveStructureDialog(page).saveToTemplatesButton;
    const saveStructureTextarea =
      SaveStructureDialog(page).saveStructureTextarea;

    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await CommonTopLeftToolbar(page).saveFile();
    await expect(saveToTemplatesButton).toBeDisabled();
    await takeEditorScreenshot(page, {
      mask: [saveStructureTextarea],
    });
    await SaveStructureDialog(page).cancel();
  });

  test('Verify that Multi-Tailed Arrows with elements can be saved to template and added to Canvas with correct position and layer level', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5055
    Description: Multi-Tailed Arrows with elements saved to template and added to Canvas with correct position and layer level.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows-with-elements.ket',
    );
    await CommonTopLeftToolbar(page).saveFile();
    const saveToTemplatesButton =
      SaveStructureDialog(page).saveToTemplatesButton;
    const inputText = 'multi_tail_arrows_with_elements';

    await saveToTemplatesButton.click();
    await TemplateEditDialog(page).setMoleculeName(inputText);
    await TemplateEditDialog(page).save();
    await CommonTopLeftToolbar(page).clearCanvas();

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).openSection(
      TemplateLibraryTab.UserTemplate,
    );
    await StructureLibraryDialog(page).setSearchValue(
      'multi_tail_arrows_with_elements',
    );
    await takeEditorScreenshot(page);
    await StructureLibraryDialog(page).selectTemplate(
      TemplateLibraryTab.UserTemplate,
      'multi_tail_arrows_with_elements',
    );
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Multi-Tailed Arrows with elements can be saved to KET format after following actions: changing size and positions of added tails, add/remove tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5055
    Description: Multi-Tailed Arrows with elements saved to KET format after following actions: changing size and positions of 
    added tails, add/remove tails, deletion of arrow/element.
    */
    test.slow();
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    const multiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickOnCanvas(page, 200, 400, { from: 'pageTopLeft' });
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow.addTail();

    await multiTailedArrow
      .getTailsResizeHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 200, 600);
    await multiTailedArrow
      .getTailsMoveHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 500, 500);

    await multiTailedArrow.addTail();
    await multiTailedArrow.addTail();
    await takeEditorScreenshot(page);

    await multiTailedArrow.removeTail({ tailIndex: 1 });
    await erase(page, multiTailedArrow);
    await takeEditorScreenshot(page);

    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    await verifyFileExport(
      page,
      'KET/modified-multitail-arrow-with-added-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that loaded from KET Multi-Tailed Arrow with five tails and spine length = 1.4 can can be selected and moved to another place on Canvas', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Loaded from KET Multi-Tailed Arrow with five tails and spine length = 1.4 can selected and moved to 
    another place on Canvas with correct size and position of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-5-tails-spine-1.4-new.ket',
    );
    await takeEditorScreenshot(page);
    await clickOnCanvas(page, 640, 350, { from: 'pageTopLeft' });
    await dragMouseTo(page, 300, 100);
    await takeEditorScreenshot(page);
  });

  test('Verify that 3 Multi-Tailed Arrows with default size can be added to different selected places on Canvas one by one using "Multi-Tailed Arrow Tool" button', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) added to different selected places on 
    Canvas one by one using "Multi-Tailed Arrow Tool" button and selected and moved to another places on Canvas with correct sizes 
    and positions of spines, tails and heads.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 400, 400, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 600, 600, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.hover();
    await dragMouseTo(page, 400, 200);
    await multiTailedArrow2.hover();
    await dragMouseTo(page, 600, 400);
    await multiTailedArrow3.hover();
    await dragMouseTo(page, 800, 600);
    await takeEditorScreenshot(page);
  });

  test('Verify that 3 Multi-Tailed Arrows with default size can be selected and moved together with elements and separately to other places on Canvas', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Three Multi-Tailed Arrows with default size (spine-2.5, tail-0.4, head-0.8) added to different selected places on 
    Canvas (with previously added elements) one by one using "Multi-Tailed Arrow Tool" button and they selected and moved together with 
    elements and separately to other places on Canvas with correct sizes and positions.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 800, 200, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 800, 300, { from: 'pageTopLeft' });
    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.hover();
    await dragMouseTo(page, 250, 250);
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 6 }).hover({
      force: true,
    });
    await dragMouseTo(page, 600, 250);
    await takeEditorScreenshot(page);
  });

  test('Loaded from .ket file 3 different Multi-Tailed Arrows with elements can be selected and moved together with elements and separately to other places on Canvas', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Loaded from .ket file and added to selected place on Canvas 3 different Multi-Tailed Arrows with elements selected and 
    moved together with elements and separately to other places on Canvas with correct sizes and positions.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows-with-elements.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).hover({
      force: true,
    });
    await dragMouseTo(page, 600, 250);
    await takeEditorScreenshot(page);
  });

  test('Verify that movement actions can be Undo/Redo for loaded from KET Multi-Tailed Arrows on Canvas with other elements', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Movement actions Undo/Redo for loaded from KET Multi-Tailed Arrows on Canvas with other elements.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/three-different-multi-tail-arrows-with-elements.ket',
    );
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).hover({
      force: true,
    });
    await dragMouseTo(page, 600, 250);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that movement actions can be Undo/Redo for added by Tool Multi-Tailed Arrows on Canvas with other elements', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/4898
    Description: Movement actions Undo/Redo for added by Tool Multi-Tailed Arrows on Canvas with other elements.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 800, 200, { from: 'pageTopLeft' });
    await clickOnCanvas(page, 800, 300, { from: 'pageTopLeft' });
    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.hover();
    await dragMouseTo(page, 250, 250);
    await selectPartOfMolecules(page);
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 6 }).hover({
      force: true,
    });
    await dragMouseTo(page, 600, 250);
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Load from KET Multi-Tailed Arrow with two tails and  0.5 < spine length < 0.7, verify that a tail can not be added using "Add new tail" option in menu', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with two tails and  0.5 < spine length < 0.7, a tail can't be added using "Add new tail" option 
    in menu, "Add new tail" option is disabled when right-clicking on tail/head/spine.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-spine-0.69.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    expect(
      await ContextMenu(page, multiTailedArrow1).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
  });

  test('Load from KET Multi-Tailed Arrow with two tails and spine length = 0.7, verify that only one tail to the middle can be added using "Add new tail"', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with two tails and spine length = 0.7, only one tail to the middle 
    added using "Add new tail" option in menu, after that "Add new tail" option is disabled when right-clicking on tails/head/spine, 
    after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-spine-0.7.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await ContextMenu(page, multiTailedArrow1).click(
      MultiTailedArrowOption.AddNewTail,
    );
    await takeEditorScreenshot(page);
    expect(
      await ContextMenu(page, multiTailedArrow1).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-spine-0.7-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with two tails and  0.7 < spine length < 1.4, verify that only one tail to the middle can be added using "Add new tail"', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with two tails and  0.7 < spine length < 1.4, only one tail to the middle 
    added using "Add new tail" option in menu, after that "Add new tail" option is disabled when right-clicking on tails/head/spine, 
    after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-spine-1.39.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await ContextMenu(page, multiTailedArrow1).click(
      MultiTailedArrowOption.AddNewTail,
    );
    await takeEditorScreenshot(page);
    expect(
      await ContextMenu(page, multiTailedArrow1).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-spine-1.39-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with two tails and spine length = 1.4, verify that 3 tails can be added using "Add new tail"', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with two tails and spine length = 1.4, verify that 3 tails (the first to the middle, second to the top half, 
    the third to the bottom half) added using "Add new tail" option in menu, after that "Add new tail" option is disabled when right-clicking on tails/head/spine, 
    after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-spine-1.4.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    for (let i = 0; i < 3; i++) {
      await ContextMenu(page, multiTailedArrow1).click(
        MultiTailedArrowOption.AddNewTail,
      );
    }
    await takeEditorScreenshot(page);
    expect(
      await ContextMenu(page, multiTailedArrow1).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-spine-1.4-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows, verify that tails can be added to each Multi-Tailed Arrow, after that they can be saved to KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET 3 different Multi-Tailed Arrows (small with two tails, medium with 4 tails, large with 3 tails), verify that tails 
    (3 to small, 1 to medium, 6 to large) added to each Multi-Tailed Arrow, after that they saved to KET with the correct coordinates of spines, tails and heads.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3(corrected).ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const smallMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    for (let i = 0; i < 6; i++) {
      await largeMultiTailedArrow.addTail();
    }
    await takeEditorScreenshot(page);
    expect(
      await ContextMenu(page, largeMultiTailedArrow).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await mediumMultiTailedArrow.addTail();
    await smallMultiTailedArrow.addTail();
    await smallMultiTailedArrow.addTail();
    await smallMultiTailedArrow.addTail();
    expect(
      await ContextMenu(page, smallMultiTailedArrow).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3(corrected)-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows with elements, verify that tails can be added to each Multi-Tailed Arrow, after that they can be saved to KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET 3 different Multi-Tailed Arrows with elements (small with two tails, medium with 4 tails, large with 3 tails), verify that tails 
    (3 to small, 1 to medium, 6 to large) added to each Multi-Tailed Arrow, after that they saved to KET with the correct coordinates of spines, tails and heads.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    const smallMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    for (let i = 0; i < 6; i++) {
      await largeMultiTailedArrow.addTail();
    }
    await takeEditorScreenshot(page);
    expect(
      await ContextMenu(page, largeMultiTailedArrow).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await smallMultiTailedArrow.addTail();
    await smallMultiTailedArrow.addTail();
    await smallMultiTailedArrow.addTail();
    expect(
      await ContextMenu(page, smallMultiTailedArrow).isOptionEnabled(
        MultiTailedArrowOption.AddNewTail,
      ),
    ).toBeFalsy();
    await moveMouseAway(page);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3-with-elements-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with three tails and spine length = 0.7, verify that top and bottom tails can not be removed, only middle tail can be removed', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with three tails and spine length = 0.7, verify that top and bottom tails can't be removed, 
    only middle tail removed using "Remove tail" option in menu after right-click on middle tail, after that "Remove tail" option isn't 
    in menu and changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-3-tails-spine-0.7.ket',
    );
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await multiTailedArrow1.bottomTailMoveHandler.click();
    await takeEditorScreenshot(page);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await multiTailedArrow1.topTailMoveHandler.click();
    await takeEditorScreenshot(page);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-2-tails-spine-0.7-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with five tails and spine length = 1.4, verify that top and bottom tails can not be removed, only 3 middle tails can be removed', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with five tails and spine length = 1.4, verify that top and bottom tails can't be removed, only 3 
    middle tails removed using "Remove tail" option in menu after right-click on each tail, after that changed Multi-Tailed Arrow 
    saved to KET with the correct coordinates of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-5-tails-spine-1.4-new.ket',
    );
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    expect(
      await ContextMenu(
        page,
        multiTailedArrow1.bottomTailMoveHandler,
      ).isOptionEnabled(MultiTailedArrowOption.AddNewTail),
    ).toBeFalsy();
    expect(
      await ContextMenu(
        page,
        multiTailedArrow1.topTailMoveHandler,
      ).isOptionEnabled(MultiTailedArrowOption.AddNewTail),
    ).toBeFalsy();
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await multiTailedArrow1.removeTail({ tailIndex: 2 });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-5-tails-spine-1.4-new-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows, verify that tails can be removed from each Multi-Tailed Arrow, after that they can be saved to KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET 3 different Multi-Tailed Arrows (small with two tails, medium with 4 tails, large with 3 tails), 
    verify that tails (0 from small, 2 from medium, 1 from large) removed from each Multi-Tailed Arrow, after that they saved to 
    KET with the correct coordinates of spines, tails and heads.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3(corrected).ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumMultiTailedArrow.removeTail({ tailIndex: 0 });
    await mediumMultiTailedArrow.removeTail({ tailIndex: 1 });
    await largeMultiTailedArrow.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3-removed-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows with elements, verify that tails can be removed from each Multi-Tailed Arrow, after that they can be saved to KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET 3 different Multi-Tailed Arrows with elements (small with two tails, medium with 4 tails, large with 3 tails), 
    verify that tails (0 from small, 2 from medium, 1 from large) removed from each Multi-Tailed Arrow, after that they saved to 
    KET with the correct coordinates of spines, tails and heads.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumMultiTailedArrow.removeTail({ tailIndex: 0 });
    await largeMultiTailedArrow.removeTail({ tailIndex: 0 });
    await mediumMultiTailedArrow.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3-with-elements-removed-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with five tails and spine length = 2.1, verify that new tails can not be added and "Add new tail" option is disabled', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Load from KET Multi-Tailed Arrow with five tails and spine length = 2.1, verify that new tails can't be added and "Add new tail" option is 
    disabled, after that remove two tails (2 and 3 or 3 and 4) using "Remove tail", make sure that 3 more tails added using "Add new tail", after that 
    changed Multi-Tailed Arrow with 6 tails saved to KET with the correct coordinates of spine, tails and head.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-5-tails-spine-2.1.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await clickInTheMiddleOfTheCanvas(page, 'left', {
      waitForMergeInitialization: true,
    });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);
    for (let i = 0; i < 3; i++) {
      await multiTailedArrow1.addTail();
    }
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-5-tails-spine-2.1-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that Undo/Redo actions can be performed for added from KET Multi-Tailed Arrow with two tails and spine length = 1.4 after adding/removing of tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Undo/Redo actions performed for added from KET Multi-Tailed Arrow with two tails and spine 
    length = 1.4 after adding/removing of tails.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-2-tails-1.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    for (let i = 0; i < 3; i++) {
      await multiTailedArrow1.addTail();
    }
    await takeEditorScreenshot(page);
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added from KET 3 different Multi-Tailed Arrows on Canvas with elements after adding/removing of tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Undo/Redo actions performed for added from KET 3 different Multi-Tailed Arrows on Canvas with elements after 
    adding/removing of tails.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumMultiTailedArrow.removeTail({ tailIndex: 0 });
    await largeMultiTailedArrow.removeTail({ tailIndex: 0 });
    await mediumMultiTailedArrow.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) can be performed for loaded from KET 3 different Multi-Tailed Arrow after adding of tails and removing of tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for loaded from KET 
    3 different Multi-Tailed Arrow after adding of tails and removing of tails with correct quantity of tails.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3(corrected).ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumMultiTailedArrow.removeTail({ tailIndex: 0 });
    await mediumMultiTailedArrow.removeTail({ tailIndex: 1 });
    await largeMultiTailedArrow.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) can be performed for loaded from KET 3 different Multi-Tailed Arrow after adding of tails and removing of tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5056
    Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for loaded from KET 
    3 different Multi-Tailed Arrow after adding of tails and removing of tails with correct quantity of tails.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3(corrected).ket',
    );
    const largeMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const mediumMultiTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumMultiTailedArrow.removeTail({ tailIndex: 0 });
    await mediumMultiTailedArrow.removeTail({ tailIndex: 1 });
    await largeMultiTailedArrow.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Using "Multi-Tailed Arrow Tool" button, add 3 default Multi-Tailed Arrow to Canvas, add 1 tail to the first one, 2 tails to the second and 3 to the third', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Using "Multi-Tailed Arrow Tool" button, add 3 default Multi-Tailed Arrow to Canvas, add 1 tail to the first one, 2 tails to the second
     * and 3 to the third, verify that these 3 Multi-Tailed Arrows saved to KET with the correct coordinates of spines, tails and heads.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    await multiTailedArrow1.addTail();

    await multiTailedArrow2.addTail();
    await multiTailedArrow2.addTail();

    await multiTailedArrow3.addTail();
    await multiTailedArrow3.addTail();
    await multiTailedArrow3.addTail();

    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/three-reaction-arrow-with-added-tails-to-compare.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add 3 default Multi-Tailed Arrow to Canvas, add 1 tail to first one, 2 tails to second and 3 to third', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Using "Multi-Tailed Arrow Tool" button, add 2 default Multi-Tailed Arrow to Canvas, add 3 tails to each arrow,
     * remove 1 middle tail for the first and 2 tails for the second, verify that these 2 Multi-Tailed Arrows saved to KET
     * with the correct coordinates of spines, tails and heads.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();

    await multiTailedArrow2.addTail();
    await multiTailedArrow2.addTail();
    await multiTailedArrow2.addTail();

    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });

    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    await multiTailedArrow2.removeTail({ tailIndex: 0 });
    await multiTailedArrow2.removeTail({ tailIndex: 1 });

    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/two-reaction-arrow-with-removed-tails-to-compare.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add 1 default Multi-Tailed Arrow to Canvas, verify that 3 tails can be added using "Add new tail"', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Using "Multi-Tailed Arrow Tool" button, add 1 default Multi-Tailed Arrow to Canvas, verify that 3 tails added using "Add new tail" (5 are in total),
     *  remove two tails (2 and 3 or 3 and 4) using "Remove tail", make sure that 3 more tails added using "Add new tail", after that changed Multi-Tailed Arrow
     *  with 6 tails saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);

    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/one-reaction-arrow-with-six-tails-to-compare.ket',
      FileType.KET,
    );
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool 1 default Multi-Tailed Arrow with two tails after adding/removing of tails', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Undo/Redo actions performed for added by Tool 1 default Multi-Tailed Arrow with two tails after adding/removing of tails.
     * After Undo, the tails don't return to their original positions. After fixing the bug, the screenshot needs to be updated.
     * A bug has been logged: https://github.com/epam/ketcher/issues/5548
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool 3 default Multi-Tailed Arrows after adding/removing of tails', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Verify that Undo/Redo actions performed for added by Tool 3 default Multi-Tailed Arrows after adding/removing of tails.
     * After Undo, the tails don't return to their original positions. After fixing the bug, the screenshot needs to be updated.
     * A bug has been logged: https://github.com/epam/ketcher/issues/5548
     */
    test.slow();
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();

    await multiTailedArrow2.addTail();
    await multiTailedArrow2.addTail();

    await multiTailedArrow3.addTail();
    await multiTailedArrow3.addTail();
    await multiTailedArrow3.addTail();
    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });
    await multiTailedArrow3.removeTail({ tailIndex: 0 });
    await multiTailedArrow3.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for added by Tool default Multi-Tailed Arrow after adding of tails and removing of tails', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for added by Tool default Multi-Tailed Arrow
     * after adding of tails and removing of tails with correct quantity of tails.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 400, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for added by Tool default Multi-Tailed Arrow after adding of tails and removing of tails', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for added by Tool default Multi-Tailed Arrow
     * after adding of tails and removing of tails with correct quantity of tails.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await multiTailedArrow1.removeTail({ tailIndex: 1 });
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 400, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that loaded from KET Multi-Tailed Arrow after adding/removing of tails can be selected and moved with correct size and position of spine, tails and head', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Loaded from KET Multi-Tailed Arrow after adding/removing of tails selected and moved with correct size and position of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-2-tails-1.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);

    await multiTailedArrow1.click();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
  });

  test('Verify that added by Tool Multi-Tailed Arrow after adding/removing of tails can be selected and moved with correct size and position of spine, tails and head', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5056
     * Description: Added by Tool Multi-Tailed Arrow after adding/removing of tails selected and moved
     * with correct size and position of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );

    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);

    await multiTailedArrow1.removeTail({ tailIndex: 0 });
    await takeEditorScreenshot(page);

    await multiTailedArrow1.getSpineMoveHandler().hover();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
  });

  test('Load from KET default Multi-Tailed Arrow, verify that head arrow can be moved up to 0.15 from the edge, after that changed Multi-Tailed Arrow can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Load from KET default Multi-Tailed Arrow, head arrow moved up to 0.15 from the edge, after that changed
     * Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 300);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-default-head-up-expected.ket',
      FileType.KET,
    );
  });

  test('Load KET default Multi-Tailed Arrow, verify that head arrow can be moved down to 0.15 from the edge, after that changed Multi-Tailed Arrow can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Load from KET default Multi-Tailed Arrow, head arrow moved down to 0.15 from the edge, after that changed
     * Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-default-head-down-expected.ket',
      FileType.KET,
    );
  });

  test('KET default Multi-Tailed Arrow, verify that size of head arrow can be reduced to left (minimal size is 0.5), changed Multi-Tailed Arrow can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Load from KET default Multi-Tailed Arrow, verify that size of head arrow reduced to left (minimal size is 0.5),
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-default-head-minimal-size-expected.ket',
      FileType.KET,
    );
  });

  test('KET default Multi-Tailed Arrow, verify that size of head arrow can be increased to right, changed Multi-Tailed Arrow can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Load from KET default Multi-Tailed Arrow, verify that size of head arrow increased to right,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 800, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-default-head-increase-size-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that head arrow can be moved up to 0.15 from edge, after that can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that head arrow moved up to 0.15 from the edge,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 200);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-default-head-up-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that head arrow can be moved down up to 0.15 from edge, and can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that head arrow moved down up to 0.15 from the edge,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-default-head-down-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add Multi-Tailed Arrow, verify that size of head arrow can be reduced to left (minimal size is 0.5), after saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that size of head arrow reduced to left (minimal size is 0.5),
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-default-head-minimal-size-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that size of head arrow can be increased to right, after that can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that size of head arrow increased to right,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 800, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-default-head-increase-size-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows to Canvas with elements and verify that head arrow can be moved and its size can be changed for each of them', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Load from KET 3 different Multi-Tailed Arrows to Canvas with elements and verify that head arrow moved and its size 
    changed for each of them, after that changed Multi-Tailed Arrows and elements saved to KET with the correct coordinates of spines, tails and heads.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 500, 600, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await clickOnCanvas(page, 700, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow2.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow2.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await selectPartOfMolecules(page);
    await multiTailedArrow3.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow3.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow1.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 300, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3-with-elements-moved-and-resized-heads-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add 3 different Multi-Tailed Arrows, verify that head arrow can be moved and its size can be changed for each of them', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Using "Multi-Tailed Arrow Tool" button, add 3 different Multi-Tailed Arrows, verify that head arrow moved 
    and its size can be changed for each of them, after that changed Multi-Tailed Arrows saved to KET with the correct coordinates of spines, tails and heads.
    */

    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 400, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await selectPartOfMolecules(page);
    await multiTailedArrow2.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow2.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow3.getHeadMoveHandler().hover();
    await dragMouseTo(page, 300, 600);
    await multiTailedArrow3.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrows-3-with-elements-moved-and-resized-heads-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that Undo/Redo actions can be performed for added from KET default Multi-Tailed Arrow after moving/changing size of head ', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Verify that Undo/Redo actions performed for added from KET default Multi-Tailed Arrow after moving/changing size of head .
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added from KET 3 different Multi-Tailed Arrows on Canvas with elements after moving/changing size of heads', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Undo/Redo actions performed for added from KET 3 different Multi-Tailed Arrows on 
    Canvas with elements after moving/changing size of heads.
    */
    test.slow();
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await mediumTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await selectPartOfMolecules(page);
    await largeTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await largeTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await smallTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 300, 600);
    await smallTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for loaded from KET 3 
    different Multi-Tailed Arrow after moving/changing size of head.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await smallTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await smallTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await mediumTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await mediumTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await largeTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 300, 600);
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 750, 600, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for loaded from KET 3 
    different Multi-Tailed Arrow after moving/changing size of head.
    */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await smallTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await smallTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await mediumTailedArrow.getHeadMoveHandler().hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await mediumTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 900, 500);

    await largeTailedArrow.getHeadResizeHandler().hover({ force: true });
    await dragMouseTo(page, 300, 600);
    await takeEditorScreenshot(page);
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 750, 600, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that loaded from KET Multi-Tailed Arrow after moving/changing size of head can be selected and moved to new position', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Loaded from KET Multi-Tailed Arrow after moving/changing size of head selected and moved with correct size and position of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getSpineMoveHandler().hover();
    await dragMouseTo(page, 400, 200);
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool default Multi-Tailed Arrow after moving/changing size of head', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5058
     * Description: Undo/Redo actions performed for added by Tool default Multi-Tailed Arrow after moving/changing size of head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool 3 default Multi-Tailed Arrows after moving/changing size of heads', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Undo/Redo actions performed for added by Tool 3 default Multi-Tailed Arrows after moving/changing size of heads.
    */
    test.slow();
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 400, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow2.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow2.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow3.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow3.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for added 
    by Tool 3 different Multi-Tailed Arrow after moving/changing size of head.
    */

    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 400, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow2.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow2.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow3.getHeadMoveHandler().hover();
    await dragMouseTo(page, 300, 600);
    await multiTailedArrow3.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 650, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for added 
    by Tool 3 different Multi-Tailed Arrow after moving/changing size of head.
    */

    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 300, 400, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 400, 500, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );

    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow2.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow2.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow3.getHeadMoveHandler().hover();
    await dragMouseTo(page, 300, 600);
    await multiTailedArrow3.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 900, 400, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Verify that added by Tool Multi-Tailed Arrow after moving/changing size of head can be selected and moved with correct size and position of spine, tails and head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5058
    Description: Added by Tool Multi-Tailed Arrow after moving/changing size of head selected and moved with correct size and position of spine, tails and head.
    */

    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.getHeadMoveHandler().hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.getHeadResizeHandler().hover();
    await dragMouseTo(page, 900, 500);

    await multiTailedArrow1.hover();
    await dragMouseTo(page, 300, 300);
    await takeEditorScreenshot(page);
  });

  test('Load from KET default Multi-Tailed Arrow, verify that top tail can be moved up and bottom tail can be moved down, after that can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Load from KET default Multi-Tailed Arrow, verify that top tail moved up and bottom tail moved down,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.topTailMoveHandler.hover();
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailMoveHandler.hover();
    await dragMouseTo(page, 500, 600);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/moved-toptail-and-bottomtail-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET default Multi-Tailed Arrow, verify that top tail can be moved down up to 0.15 from head arrow and bottom tail can be moved up to 0.5 from top tail', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Load from KET default Multi-Tailed Arrow, verify that top tail moved down up to 0.15 from head arrow and bottom
     * tail moved up to 0.5 from top tail, after that changed Multi-Tailed Arrow can be saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.topTailMoveHandler.hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.bottomTailMoveHandler.hover();
    await dragMouseTo(page, 500, 200);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/moved-toptail-and-bottomtail-to-head-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET Multi-Tailed Arrow with tail length = 1, verify that size of two tails can be reduced to right (minimal size is 0.4), after that saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Load from KET Multi-Tailed Arrow with tail length = 1, verify that size of two tails reduced to right (minimal size is 0.4),
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-2-tails-1.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.topTailResizeHandler.hover();
    await dragMouseTo(page, 700, 100);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-2-tails-reduced-1-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET default Multi-Tailed Arrow, verify that size of two tails can be increased to left, after that changed Multi-Tailed Arrow can be saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Load from KET default Multi-Tailed Arrow, verify that size of two tails increased to left,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.topTailResizeHandler.hover();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-default-increased-to-left-expected.ket',
      FileType.KET,
    );
  });

  test('Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that top tail can be moved up and bottom tail can be moved down', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that top tail moved up and
     * bottom tail moved down, after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.topTailMoveHandler.hover();
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailMoveHandler.hover();
    await dragMouseTo(page, 500, 600);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-moved-toptail-and-bottomtail-expected.ket',
      FileType.KET,
    );
  });

  test('Add default Multi-Tailed Arrow by button, verify that top tail can be moved down up to 0.15 from head arrow and bottom tail can be moved up to 0.5 from top tail', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Add default Multi-Tailed Arrow by button, verify that top tail moved down up to 0.15 from head arrow and bottom
     * tail moved up to 0.5 from top tail, after that changed Multi-Tailed Arrow can be saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.topTailMoveHandler.hover();
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.bottomTailMoveHandler.hover();
    await dragMouseTo(page, 500, 200);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-moved-toptail-and-bottomtail-to-head-expected.ket',
      FileType.KET,
    );
  });

  test('Add default Multi-Tailed Arrow by button, verify that size of two tails can be reduced to right (minimal size is 0.4) and increased to left', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, verify that size of two tails reduced to
     * right (minimal size is 0.4) and increased to left after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1.topTailResizeHandler.hover();
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1.bottomTailResizeHandler.hover();
    await dragMouseTo(page, 700, 100);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-2-tails-reduced-1-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET 3 different Multi-Tailed Arrows with elements and verify that top and bottom tails can be moved and its size can be changed for each of them', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Load from KET 3 different Multi-Tailed Arrows to Canvas with elements and verify that top and bottom tails moved and its size 
    changed for each of them, after that changed Multi-Tailed Arrows and elements saved to KET with the correct coordinates of spines, tails and heads.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    await takeEditorScreenshot(page);
    await largeTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await largeTailedArrow.bottomTailResizeHandler.hover({
      force: true,
    });
    await dragMouseTo(page, 700, 100);

    await mediumTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await mediumTailedArrow.bottomTailResizeHandler.hover({
      force: true,
    });
    await dragMouseTo(page, 700, 100);

    await smallTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await smallTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrows-3-with-elements-moved-and-resized-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Add 3 default Multi-Tailed Arrows by button, verify that top and bottom tails can be moved and its size can be changed for each of them', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Using "Multi-Tailed Arrow Tool" button, add 3 default Multi-Tailed Arrows, verify that that top and bottom tails moved 
    and its size changed for each of them, after that changed Multi-Tailed Arrows saved to KET with the correct coordinates of spines, tails and heads.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 300, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 600, 450, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await multiTailedArrow3.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow3.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await multiTailedArrow2.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow2.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrows-3-moved-and-resized-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that Undo/Redo actions can be performed for added from KET default Multi-Tailed Arrow after moving/changing size of top and bottom tails ', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Undo/Redo actions performed for added from KET default Multi-Tailed Arrow after moving/changing size of top and bottom tails .
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);

    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);

    await multiTailedArrow1.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 4; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 4; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify Undo/Redo actions can be performed for added from KET 3 different Multi-Tailed Arrows with elements after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Undo/Redo actions performed for added from KET 3 different Multi-Tailed Arrows on Canvas with elements after moving/changing size of top and bottom tails.
    */
    test.slow();
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3-with-elements.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 3,
      }),
    );
    const readGeometry = async () => {
      const ket: {
        root: {
          nodes: Array<{
            type?: string;
            boundingBox: KetFileImageNode['boundingBox'];
            data: KetFileMultitailArrowNode;
          }>;
        };
      } = JSON.parse(await getKet(page));
      return {
        images: ket.root.nodes
          .filter((node) => node.type === 'image')
          .map((node) => node.boundingBox),
        arrows: ket.root.nodes
          .filter((node) => node.type === 'multi-tailed-arrow')
          .map((node) => node.data),
      };
    };
    const initial = await readGeometry();
    expect(initial.images).toHaveLength(2);
    expect(initial.arrows).toHaveLength(3);
    const states = [initial];
    const expectTailChange = async (arrowIndex: number, axis: 'x' | 'y') => {
      const before = states[states.length - 1];
      const after = await readGeometry();
      expect(after.images).toEqual(initial.images);
      expect(after.arrows.filter((_, index) => index !== arrowIndex)).toEqual(
        before.arrows.filter((_, index) => index !== arrowIndex),
      );
      const beforeArrow = before.arrows[arrowIndex];
      const afterArrow = after.arrows[arrowIndex];
      expect(afterArrow.head).toEqual(beforeArrow.head);
      expect(afterArrow.tails.pos).toHaveLength(beforeArrow.tails.pos.length);
      const tailIndex = beforeArrow.tails.pos.length - 1;
      const beforeTail = beforeArrow.tails.pos[tailIndex];
      const afterTail = afterArrow.tails.pos[tailIndex];
      expect(afterTail[axis]).not.toBe(beforeTail[axis]);
      const unchangedAxis = axis === 'x' ? 'y' : 'x';
      expect(afterTail[unchangedAxis]).toBe(beforeTail[unchangedAxis]);
      states.push(after);
    };

    await takeEditorScreenshot(page);
    const moveHandle =
      await mediumTailedArrow.bottomTailMoveHandler.boundingBox();
    const resizeHandle =
      await mediumTailedArrow.bottomTailResizeHandler.boundingBox();
    if (!moveHandle || !resizeHandle) {
      throw new Error('Expected medium-arrow bottom-tail handles');
    }
    // The move handle overlaps an image resize handle. Grab the middle of
    // the tail line between its two handles instead.
    await page.mouse.move(
      (moveHandle.x +
        moveHandle.width / 2 +
        resizeHandle.x +
        resizeHandle.width / 2) /
        2,
      (moveHandle.y +
        moveHandle.height / 2 +
        resizeHandle.y +
        resizeHandle.height / 2) /
        2,
    );
    await dragMouseTo(page, 500, 200);
    await expectTailChange(1, 'y');
    await mediumTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);
    await expectTailChange(1, 'x');

    await largeTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await expectTailChange(2, 'y');
    await largeTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);
    await expectTailChange(2, 'x');

    await smallTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await expectTailChange(0, 'y');
    await smallTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await expectTailChange(0, 'x');
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).undo();
      expect(await readGeometry()).toEqual(states[5 - i]);
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).redo();
      expect(await readGeometry()).toEqual(states[i + 1]);
    }
    await takeEditorScreenshot(page);
  });

  test('Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await mediumTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);

    await largeTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await largeTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);

    await smallTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await smallTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 700, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Cut-Paste (Ctrl+C, Ctrl+V) actions can be performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Cut-Paste (Ctrl+C, Ctrl+V) actions performed for loaded from KET 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-3.ket',
    );
    const smallTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    const mediumTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    const largeTailedArrow = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);
    await mediumTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await mediumTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);

    await largeTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await largeTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 700, 100);

    await smallTailedArrow.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await smallTailedArrow.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 700, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Loaded from KET Multi-Tailed Arrow after moving/changing size of top and bottom tails can be selected and moved to new position', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Loaded from KET Multi-Tailed Arrow after moving/changing size of top and bottom tails selected and moved with correct size and position of spine, tails and head.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);

    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 500, 100);

    await multiTailedArrow1.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await takeEditorScreenshot(page);

    await multiTailedArrow1.spineMoveHandler.hover({ force: true });
    await dragMouseTo(page, 900, 400);
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool default Multi-Tailed Arrow with two tails after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Undo/Redo actions performed for added by Tool default Multi-Tailed Arrow with two tails after moving/changing size of top and bottom tails.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);

    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 500, 100);

    await multiTailedArrow1.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await takeEditorScreenshot(page);

    for (let i = 0; i < 4; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 4; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that Undo/Redo actions can be performed for added by Tool 3 default Multi-Tailed Arrows after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Undo/Redo actions performed for added by Tool 3 default Multi-Tailed Arrows after moving/changing size of top and bottom tails.
    */
    test.slow();
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 300, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 600, 450, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await selectPartOfMolecules(page);
    await multiTailedArrow3.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow3.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await multiTailedArrow2.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow2.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
    for (let i = 0; i < 6; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Copy-Paste (Ctrl+C, Ctrl+V) actions can be performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Copy-Paste (Ctrl+C, Ctrl+V) actions performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 300, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 600, 450, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await selectPartOfMolecules(page);
    await multiTailedArrow3.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow3.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await multiTailedArrow2.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow2.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 800, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Cut-Paste (Ctrl+X, Ctrl+V) actions can be performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Cut-Paste (Ctrl+X, Ctrl+V) actions performed for added by Tool 3 different Multi-Tailed Arrow after moving/changing size of top and bottom tails.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await clickOnCanvas(page, 500, 300, { from: 'pageTopLeft' });
    const multiTailedArrow2 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 1,
      }),
    );
    await clickOnCanvas(page, 600, 450, { from: 'pageTopLeft' });
    const multiTailedArrow3 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 2,
      }),
    );
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await selectPartOfMolecules(page);
    await multiTailedArrow3.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow3.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);

    await multiTailedArrow2.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 500, 200);
    await multiTailedArrow2.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);

    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 800, 350, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Added by Tool Multi-Tailed Arrow after moving/changing size of top and bottom tails can be selected and moved to new position on Canvas', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Added by Tool Multi-Tailed Arrow after moving/changing size of top and bottom tails selected and moved with correct size and position of spine, tails and head.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);

    await multiTailedArrow1.bottomTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 400, 400);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 200);
    await takeEditorScreenshot(page);

    await multiTailedArrow1.topTailMoveHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await multiTailedArrow1.topTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await multiTailedArrow1.getSpineMoveHandler().hover();
    await dragMouseTo(page, 900, 400);
    await takeEditorScreenshot(page);
  });

  test('Load from KET default Multi-Tailed Arrow with 3 tails, verify that middle tail can be moved up to 0.35 from top tail, after that saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Loaded from KET default Multi-Tailed Arrow with 3 tails, middle tail moved up to 0.35 from top tail,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-3-tails-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 500, 300);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-3-tails-default-middle-tail-up-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET default Multi-Tailed Arrow with 3 tails, verify that middle tail can be moved down up to 0.35 from top tail, after that saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Loaded from KET default Multi-Tailed Arrow with 3 tails, middle tail moved down up to 0.35 from top tail,
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-3-tails-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 500, 600);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-3-tails-default-middle-tail-down-expected.ket',
      FileType.KET,
    );
  });

  test('Load from KET default Multi-Tailed Arrow with 3 tails, size of three tails can be reduced by middle tail to right (minimal size is 0.4), after that saved to KET', async () => {
    /**
     * Test case: https://github.com/epam/ketcher/issues/5107
     * Description: Loaded from KET default Multi-Tailed Arrow with 3 tails, size of three tails reduced by middle tail to right (minimal size is 0.4),
     * after that changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-3-tails-default.ket',
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsResizeHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsResizeHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 800, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/multi-tailed-arrow-3-tails-default-middle-tail-to-left-right-expected.ket',
      FileType.KET,
    );
  });

  test('By button, add default Multi-Tailed Arrow, add 3 new tails by right-click, verify that size of five tails can be increased to left, reduced to right', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, add 3 new tails by right-click, size of five 
    tails increased to left, reduced to right (minimal size is 0.4) by middle tail, after that changed Multi-Tailed Arrow saved to KET 
    with the correct coordinates of spine, tails and head.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsResizeHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsResizeHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 800, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-3-tails-default-middle-tail-to-left-right-expected.ket',
      FileType.KET,
    );
  });

  test('By button, add default Multi-Tailed Arrow, add 3 new tails by right-click, and manupulate with tails, after that save in KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, add 3 new tails by right-click, 
    move up the second tail up to 0.35 from top tail, move down the fourth tail up to 0.35 from bottom tail, move 
    medium tail to the second/fourth, it's automatically returned to the nearest available place, after that 
    changed Multi-Tailed Arrow saved to KET with the correct coordinates of spine, tails and head.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 2 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 1 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 600);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-3-tails-default-manupulate-with-tails-expected.ket',
      FileType.KET,
    );
  });

  test('By button, add default Multi-Tailed Arrow, add 3 new tails by right-click, and manupulate with tails and add extra tails, after that save in KET', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5107
    Description: Using "Multi-Tailed Arrow Tool" button, add default Multi-Tailed Arrow, add 3 new tails by right-click, move up the second tail 
    up to 0.35 from top tail, move down the fourth tail up to 0.35 from bottom tail, move up medium tail up to the 0.35 from the second, add one 
    more tail and move it down up to 0.35 from the fourth, add one more tail, verify that can't add more tails, after that changed Multi-Tailed Arrow 
    saved to KET with the correct coordinates of spine, tails and head.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 2 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 300);
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 1 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 600);
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 0 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1.addTail();
    await takeEditorScreenshot(page);
    await multiTailedArrow1
      .getTailsMoveHandler({ tailIndex: 3 })
      .hover({ force: true });
    await dragMouseTo(page, 400, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1.addTail();
    await ContextMenu(page, multiTailedArrow1).open();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/button-added-multi-tailed-arrow-3-tails-default-manupulate-with-extra-tails-expected.ket',
      FileType.KET,
    );
  });

  test('Verify that added from KET file default Multi-Tailed Arrow is displayed on preview and can be saved separately to PNG/SVG files with correct positions and layers', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2129
     * Description: Added from KET file default Multi-Tailed Arrow is displayed on preview and can be saved separately to PNG/SVG files with correct positions and layers.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrow-to-compare.ket',
    );
    await takeEditorScreenshot(page);
    await verifySVGExport(page);
    await verifyPNGExport(page);
  });

  test('Verify that added by Tool default Multi-Tailed Arrows is displayed on preview and can be saved separately to PNG/SVG files with correct positions and layers', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2129
     * Description: Added by Tool default Multi-Tailed Arrows is displayed on preview and can be saved separately to PNG/SVG files with correct positions and layers.
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await verifySVGExport(page);
    await verifyPNGExport(page);
  });

  test('Verify added from KET Multi-Tailed Arrows with elements saved to PNG/SVG can be added to Canvas by Tool as PNG/SVG images with the correct positions of elements', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2129
     * Description: Added from KET Multi-Tailed Arrows with elements saved to PNG/SVG can be added to Canvas by Tool as PNG/SVG images with the correct positions of elements.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/multi-tailed-arrows-with-elements.ket',
    );
    await takeEditorScreenshot(page);
    await verifySVGExport(page);
    await verifyPNGExport(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await openImageAndAddToCanvas(
      page,
      'Images/multi-tailed-arrows-with-elements.svg',
    );
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await openImageAndAddToCanvas(
      page,
      'Images/multi-tailed-arrows-with-elements.png',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that 15 Multi-Tailed Arrows with 80 images of allowed format (PNG, SVG) and 50 structures can be opened from SVG/PNG file with the correct size of file', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2129
     * Description: 15 Multi-Tailed Arrows with 80 images of allowed format (PNG, SVG) and 50 structures can be opened together from SVG/PNG file with the correct size of file.
     */
    await openImageAndAddToCanvas(
      page,
      'Images/multi-tailed-arrows-15-with-images-png-svg-80-with-structures-50.svg',
    );
    await CommonTopRightToolbar(page).setZoomInputValue('20');
    await takeEditorScreenshot(page);
    await CommonTopLeftToolbar(page).clearCanvas();
    await CommonTopRightToolbar(page).resetZoom();
    await openImageAndAddToCanvas(
      page,
      'Images/multi-tailed-arrows-15-with-images-png-svg-80-with-structures-50.png',
    );
    await CommonTopRightToolbar(page).setZoomInputValue('20');
    await takeEditorScreenshot(page);
  });

  test('Verify that reactions with MTA and Benzene Rings are in the same positions after Aromatize/Dearomatize actions', async () => {
    /**
    Test case: https://github.com/epam/Indigo/issues/2236
    Description: Verify that added to Canvas from KET reactions with Multi-Tailed and single arrows (3-1-2-1-1, 2:2) 
    and Benzene Rings are on the same positions after Aromatize (Ctrl+A)/Dearomatize (Ctrl+Alt+A) actions for Benzene Rings 
    and can be saved to .ket file with correct positions, after that loaded from .ket file with correct positions
    Case:
        1. Add a reaction from a KET file to the Canvas.
        2. Perform Aromatize and Dearomatize actions, verify the reaction's position using screenshots.
        3. Verify the saved KET file matches the expected KET file.
        4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-single-reactions-3-1-2-1-1-2x2-aromatize.ket',
    );
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).aromatize();
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).dearomatize();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-single-reactions-3-1-2-1-1-2x2-aromatize-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-single-reactions-3-1-2-1-1-2x2-aromatize-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Multi-Tailed Arrows with elements can be saved to KET format after following actions: selection, movement of arrow itself, changing of size and position of head', async () => {
    /*
    Test case: https://github.com/epam/ketcher/issues/5055
    Description: Multi-Tailed Arrows with elements saved to KET format with the correct coordinates of spines, tails and heads and 
    elements position after the following actions: selection, movement of arrow itself, changing of size and position of head.
    */
    await LeftToolbar(page).selectArrowTool(ArrowTool.MultiTailedArrow);
    await clickOnCanvas(page, 600, 400, { from: 'pageTopLeft' });
    const multiTailedArrow1 = await MultiTailedArrow(
      page,
      getArrowLocator(page, {
        arrowType: ArrowType.MultiTailedArrow,
        arrowId: 0,
      }),
    );
    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickOnCanvas(page, 200, 400, { from: 'pageTopLeft' });
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await clickOnCanvas(page, 600, 400, { from: 'pageTopLeft' });
    await multiTailedArrow1.headResizeHandler.hover({ force: true });
    await dragMouseTo(page, 800, 500);
    await multiTailedArrow1.headMoveHandler.hover({ force: true });
    await dragMouseTo(page, 800, 500);
    await multiTailedArrow1.bottomTailResizeHandler.hover({ force: true });
    await dragMouseTo(page, 200, 500);
    await takeEditorScreenshot(page);
    await multiTailedArrow1.spineMoveHandler.hover({ force: true });
    await dragMouseTo(page, 616, 144);
    await clickOnCanvas(page, 100, 100, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/modified-multitail-arrow-expected.ket',
      FileType.KET,
    );
  });

  const testConfigs1 = [
    {
      description: '1. Verify that single reaction with MTA is aligned',
      detailedDescription: `Add to Canvas single reaction from KET with not corrupted elements (not atoms) and Multi-Tailed Arrow (3:1),
      where elements are shifted, but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action,
      Multi-Tailed arrow has default Indigo sizes, they can be saved to .ket file with correct coordinates,
      after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-single-reaction-3x1-layout.ket',
      expectedFile: 'KET/ket-single-reaction-3x1-layout-expected.ket',
    },
    {
      description: '2. Verify that 2 single reactions with MTA are aligned',
      detailedDescription: `Add to Canvas 2 single reactions from KET with not corrupted elements (not atoms) and Multi-Tailed Arrow (2:1, 3:1),
      where elements are shifted, but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action,
      Multi-Tailed arrows have default Indigo sizes, they can be saved to .ket file with correct coordinates,
      after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-single-reactions-2x1-3x1-layout.ket',
      expectedFile: 'KET/ket-single-reactions-2x1-3x1-layout-expected.ket',
    },
    {
      description:
        '3. Verify that 2 single reactions with atoms and MTA are aligned',
      detailedDescription: `Add to Canvas 2 single reactions from KET with not corrupted elements (atoms) and Multi-Tailed Arrow (2:1, 3:1),
      where elements are shifted, but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action,
      Multi-Tailed arrows have default Indigo sizes
      (for reaction 2:1 - tails = 0.5, head arrow = 6.5, spine = 3.5; for reaction 3:1 - tails = 0.5, head arrow = 6.5, spine = 7),
      they can be saved to .ket file with correct coordinates,
      after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-single-reactions-2x1-3x1-with-atoms-layout.ket',
      expectedFile:
        'KET/ket-single-reactions-2x1-3x1-with-atoms-layout-expected.ket',
    },
    {
      description: '4. Verify that cascade reaction with MTA is aligned',
      detailedDescription: `Add to Canvas cascade reaction from KET with not corrupted elements, Multi-Tailed and single Arrows (3-1-2-1-1),
      where elements are shifted, but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action,
      Multi-Tailed arrow has default Indigo sizes with aligned elements, single arrow is filled,
      they can be saved to .ket file with correct coordinates, after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-cascade-reaction-3-1-2-1-1-layout.ket',
      expectedFile: 'KET/ket-cascade-reaction-3-1-2-1-1-layout-expected.ket',
    },
    {
      description: '5. Verify that 2 cascade reactions with MTA are aligned',
      detailedDescription: `Add to Canvas 2 cascade reactions from KET with not corrupted elements, Multi-Tailed and single Arrows,
      where elements are shifted, but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action,
      Multi-Tailed arrow has default Indigo sizes with aligned elements, single arrow is filled,
      they can be saved to .ket file with correct coordinates, after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-cascade-reactions-2-layout.ket',
      expectedFile: 'KET/ket-cascade-reactions-2-layout-expected.ket',
    },
    {
      description:
        '6. Verify that cascades of cascade reaction with MTA are aligned',
      detailedDescription: `Add to Canvas cascade reaction with several tails (5 tails) from ket, where elements are shifted,
      but they are on continuation of tails and head arrow, verify that after Layout (Ctrl+L) action, alignment of cascades is correct,
      Multi-Tailed arrow has default Indigo sizes with aligned elements, single arrow is filled,
      they can be saved to .ket file with correct coordinates, after that loaded from .ket file with correct sizes and positions`,
      file: 'KET/ket-cascade-reaction-tails-5-layout.ket',
      expectedFile: 'KET/ket-cascade-reaction-tails-5-layout-expected.ket',
    },
  ];

  for (const { description, file, expectedFile } of testConfigs1) {
    test(`${description} after Layout action`, async () => {
      /**
      Test case: https://github.com/epam/Indigo/issues/2236
      Description: ${detailedDescription}
      Case: 
          1. Add a reaction from a KET file to the Canvas.
          2. Perform Layout action, verify the reaction's position using screenshots.
          3. Verify the saved KET file matches the expected KET file.
          4. Load the expected KET file and verify its appearance using screenshots.
       */
      await openFileAndAddToCanvasAsNewProject(page, file);
      await takeEditorScreenshot(page);
      await IndigoFunctionsToolbar(page).layout();
      await takeEditorScreenshot(page);
      await verifyFileExport(page, expectedFile, FileType.KET);
      await openFileAndAddToCanvasAsNewProject(page, expectedFile);
      await takeEditorScreenshot(page);
    });
  }

  test('Verify that elements of cascade reaction are corrected and aligned after Layout action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade reaction from KET with not corrupted elements, Multi-Tailed and single Arrows (3-1-2-1-1),
     * where elements are shifted, but they are on continuation of tails and head arrow, corrupt elements, verify that after Layout (Ctrl+L) action,
     * Multi-Tailed arrow has default Indigo sizes with aligned, corrected elements, single arrow is filled, they can be saved to .ket file with correct coordinates,
     * after that loaded from .ket file with correct sizes and positions
     * Case: 
          1. Add a reaction from a KET file to the Canvas.
          2. Corrupt elements by moving of atoms, verify the reaction's position using screenshots.
          2. Perform Layout action, verify the reaction's position using screenshots.
          3. Verify the saved KET file matches the expected KET file.
          4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-clean-up.ket',
    );
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'P' }).first().hover({
      force: true,
    });
    await dragMouseTo(page, 540, 260);
    await getAtomLocator(page, { atomLabel: 'F' }).first().hover({
      force: true,
    });
    await dragMouseTo(page, 700, 340);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).layout();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-corrected-layout-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-corrected-layout-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that elements of cascade reaction are corrected after Clean Up action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade and single reaction from KET with not corrupted elements, Multi-Tailed and single Arrows (3-1-2-1-1),
     * corrupt elements, make Clean Up (Ctrl+Shift+L) action, verify that corrupted elements are corrected, they can be saved to .ket file with correct coordinates,
     * after that loaded from .ket file with correct sizes and positions
     * Case: 
          1. Add a reaction from a KET file to the Canvas.
          2. Corrupt elements by moving of atoms, verify the reaction's position using screenshots.
          2. Perform Clean Up action, verify the reaction's position using screenshots.
          3. Verify the saved KET file matches the expected KET file.
          4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-clean-up.ket',
    );
    await takeEditorScreenshot(page);
    await getAtomLocator(page, { atomLabel: 'P' }).first().hover({
      force: true,
    });
    await dragMouseTo(page, 540, 260);
    await getAtomLocator(page, { atomLabel: 'F' }).first().hover({
      force: true,
    });
    await dragMouseTo(page, 700, 340);
    await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).cleanUp();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-corrected-clean-up-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-corrected-clean-up-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify single bonds of cascade reaction after calculate CIP action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade reaction from KET with Multi-Tailed and single Arrows (3-1-2-1-1) and single bonds,
     * make Calculate CIP (Ctrl+P) action, verify that CIP is calculated for elements,
     * they can be saved together to .ket file with correct coordinates, after that loaded from .ket file with correct sizes and positions
     * Case:
        1. Add a reaction from a KET file to the Canvas.
        2. Perform Calculate CIP action, verify the reaction and single bonds using screenshots.
        3. Verify the saved KET file matches the expected KET file.
        4. Load the expected KET file and verify its appearance using screenshots.
    */
    test.slow();
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-cip.ket',
    );
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).calculateCIP();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-cip-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-cip-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify the cascade reaction after Check Structure action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade reaction from KET with Multi-Tailed and single Arrows (3-1-2-1-1),
     * make Check structure (Alt+S) action, verify that check structure is calculated for elements and elements,
     * arrows are on the same positions
     * Case:
        1. Add a reaction from a KET file to the Canvas.
        2. Perform Chech Structure action, verify pop-up using screenshots with mask and cancel.
        3. Verify the saved KET file matches the expected KET file.
        4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1.ket',
    );
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).checkStructure();
    await takeEditorScreenshot(page, {
      mask: [StructureCheckDialog(page).lastCheckInfo],
    });
    await StructureCheckDialog(page).cancel();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-check-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-check-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify the cascade reaction after Calculated Values action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade reaction from KET with Multi-Tailed and single Arrows (3-1-2-1-1),
     * make Calculate Values (Alt+C) action, verify that  Values is calculated for elements and elements,
     * arrows are on the same positions
     * Case:
        1. Add a reaction from a KET file to the Canvas.
        2. Perform Calculated Values action, verify the pop up using screenshots and close.
        3. Verify the saved KET file matches the expected KET file.
        4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1.ket',
    );
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).calculatedValues();
    await expect(
      CalculatedValuesDialog(page).chemicalFormulaInput,
    ).toContainText('[C7H14] > [C4H8]');
    await expect(CalculatedValuesDialog(page).molecularWeightInput).toHaveValue(
      '[98.189] > [56.108]',
    );
    await expect(CalculatedValuesDialog(page).exactMassInput).toHaveValue(
      '[98.110] > [56.063]',
    );
    await expect(
      CalculatedValuesDialog(page).elementalAnalysisInput,
    ).toHaveValue('[C 85.6 H 14.4] > [C 85.6 H 14.4]');
    await CalculatedValuesDialog(page).closeWindow();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-calculated-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-calculated-expected.ket',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify the cascade reaction after Hydrogens action', async () => {
    /**
     * Test case: https://github.com/epam/Indigo/issues/2236
     * Description: Add to Canvas cascade reaction from KET with Multi-Tailed and single Arrows (3-1-2-1-1),
     * Add/Remove explicit hydrogens actions, verify that only elements are affected, they can be saved to .ket file with correct coordinates,
     * after that loaded from .ket file with correct sizes and positions
     * Case:
        1. Add a reaction from a KET file to the Canvas.
        2. Perform Add/Remove explicit hydrogens action, verify the reaction using screenshots.
        3. Verify the saved KET file matches the expected KET file.
        4. Load the expected KET file and verify its appearance using screenshots.
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1.ket',
    );
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).addRemoveExplicitHydrogens();
    await takeEditorScreenshot(page);
    await IndigoFunctionsToolbar(page).addRemoveExplicitHydrogens();
    await takeEditorScreenshot(page);
    await verifyFileExport(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-hydrogens-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/ket-cascade-reaction-3-1-2-1-1-hydrogens-expected.ket',
    );
    await takeEditorScreenshot(page);
  });
});
