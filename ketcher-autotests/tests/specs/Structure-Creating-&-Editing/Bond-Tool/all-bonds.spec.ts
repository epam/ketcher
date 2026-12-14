import { test, expect, Page } from '@fixtures';
import {
  clickInTheMiddleOfTheCanvas,
  dragMouseTo,
  getCoordinatesOfTheMiddleOfTheScreen,
  moveMouseToTheMiddleOfTheScreen,
  takeEditorScreenshot,
  openFileAndAddToCanvas,
  takeLeftToolbarScreenshot,
  waitForRender,
  cutFromCanvasToClipboardByKeyboard,
  copyFromCanvasToClipboardByKeyboard,
  pasteFromClipboardToCanvasByKeyboard,
  clickOnCanvas,
  openFileAndAddToCanvasAsNewProject,
  takeElementScreenshot,
  openFileAndAddToCanvasMacro,
} from '@utils';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import {
  MicroBondType,
  MicroBondTool,
} from '@tests/pages/constants/bondSelectionTool/Constants';
import { SaveStructureDialog } from '@tests/pages/common/SaveStructureDialog';
import { Atom } from '@tests/pages/constants/atoms/atoms';
import { RightToolbar } from '@tests/pages/molecules/RightToolbar';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import {
  BottomToolbar,
  drawBenzeneRing,
} from '@tests/pages/molecules/BottomToolbar';
import { RingButton } from '@tests/pages/constants/ringButton/Constants';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { MicroBondOption } from '@tests/pages/constants/contextMenu/Constants';
import { BondTopologyOption } from '@tests/pages/constants/bondProperties/Constants';
import { BondPropertiesDialog } from '@tests/pages/molecules/canvas/BondPropertiesDialog';
import { StructureLibraryDialog } from '@tests/pages/molecules/canvas/StructureLibraryDialog';
import { FunctionalGroupsTabItems } from '@tests/pages/constants/structureLibraryDialog/Constants';
import { AtomsSetting } from '@tests/pages/constants/settingsDialog/Constants';
import { setSettingsOption } from '@tests/pages/molecules/canvas/SettingsDialog';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getBondLocator } from '@utils/macromolecules/polymerBond';
import {
  FileType,
  verifyFileExport,
  verifyPNGExport,
  verifySVGExport,
} from '@utils/files/receiveFileComparisonData';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { getMonomerLocator } from '@utils/macromolecules/monomer';
import { SGroupPropertiesDialog } from '@tests/pages/molecules/canvas/S-GroupPropertiesDialog';

const buttonIdToTitle: Record<MicroBondTool, string> = {
  [MicroBondTool.Single]: 'Single Bond (1)',
  [MicroBondTool.Double]: 'Double Bond (2)',
  [MicroBondTool.Triple]: 'Triple Bond (3)',
  [MicroBondTool.Any]: 'Any Bond (0)',
  [MicroBondTool.Aromatic]: 'Aromatic Bond (4)',
  [MicroBondTool.SingleDouble]: 'Single/Double Bond',
  [MicroBondTool.SingleAromatic]: 'Single/Aromatic Bond',
  [MicroBondTool.DoubleAromatic]: 'Double/Aromatic Bond',
  [MicroBondTool.Dative]: 'Dative Bond',
  [MicroBondTool.Hydrogen]: 'Hydrogen Bond',
  [MicroBondTool.SingleUp]: 'Single Up Bond (1)',
  [MicroBondTool.SingleDown]: 'Single Down Bond (1)',
  [MicroBondTool.SingleUpDown]: 'Single Up/Down Bond (1)',
  [MicroBondTool.DoubleCisTrans]: 'Double Cis/Trans Bond (2)',
};

let page: Page;

test.beforeAll(async ({ initMoleculesCanvas }) => {
  page = await initMoleculesCanvas();
});

test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

test.afterEach(async () => {
  await CommonLeftToolbar(page).handTool();
});

test.afterAll(async ({ closePage }) => {
  await closePage();
});

test.describe(`Bond tool:`, () => {
  // Experimental number of retries to make test more stable
  test.describe.configure({ retries: 5 });
  for (const bondType of Object.values(MicroBondTool)) {
    let point: { x: number; y: number };

    const bondTypeName = Object.entries(MicroBondTool).find(
      ([, enumValue]) => enumValue === bondType,
    )?.[0];

    const DELTA = 150;

    test(`placing ${bondTypeName} on canvas`, async () => {
      /**
       *   Test cases: EPMLSOPKET-1371, 1380, 1389, 1396, 1404, 1410, 1416, 1422, 1428, 1437, 1444, 1451, 2238, 2244
       */
      const drawnBonds = 3;
      const drawnBondsWithRing = 7;
      const bondAfterErase = 6;
      await CommonLeftToolbar(page).bondTool(bondType);
      await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);

      await clickInTheMiddleOfTheCanvas(page);

      await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).click();
      await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).click();

      const countBonds = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });

      expect(countBonds).toEqual(drawnBonds);

      await CommonTopLeftToolbar(page).clearCanvas();

      await BottomToolbar(page).clickRing(RingButton.Benzene);
      await clickInTheMiddleOfTheCanvas(page);

      await CommonLeftToolbar(page).bondTool(bondType);

      await getAtomLocator(page, { atomLabel: 'C', atomId: 6 }).click();

      const countBondsWithRing = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });

      expect(countBondsWithRing).toEqual(drawnBondsWithRing);

      await CommonLeftToolbar(page).erase();

      await getAtomLocator(page, { atomLabel: 'C', atomId: 12 }).click();

      const sizeAfterErase = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });

      expect(sizeAfterErase).toEqual(bondAfterErase);

      await CommonLeftToolbar(page).bondTool(bondType);

      await getAtomLocator(page, { atomLabel: 'C', atomId: 6 }).click();

      const sizeWithRingAndBond = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });

      expect(sizeWithRingAndBond).toEqual(drawnBondsWithRing);
      await takeEditorScreenshot(page);
      await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);
      await CommonTopLeftToolbar(page).clearCanvas();
    });

    test(`click on an existing bond using ${bondTypeName}`, async () => {
      /**
       * Test case: EPMLSOPKET-1375, 1383, 1392, 1398, 1406, 1412, 1418, 1424, 1430, 1439, 1446, 1453, 2240, 2246
       */
      await LeftToolbar(page).chain();
      await moveMouseToTheMiddleOfTheScreen(page);
      point = await getCoordinatesOfTheMiddleOfTheScreen(page);
      await dragMouseTo(page, point.x + DELTA, point.y);

      await CommonLeftToolbar(page).bondTool(bondType);

      await getBondLocator(page, { bondId: 0 }).click({ force: true });

      await CommonTopLeftToolbar(page).clearCanvas();

      await BottomToolbar(page).clickRing(RingButton.Benzene);
      await clickInTheMiddleOfTheCanvas(page);

      await CommonLeftToolbar(page).bondTool(bondType);
      const doubleBond = getBondLocator(page, {
        bondType: MicroBondType.Double,
      }).first();
      await doubleBond.click({ force: true });

      const singleBond = getBondLocator(page, {
        bondType: MicroBondType.Single,
      }).first();
      await singleBond.click({ force: true });
      await takeEditorScreenshot(page);
      await CommonTopLeftToolbar(page).clearCanvas();
    });

    test(`Undo/Redo ${bondTypeName} creation`, async () => {
      /*
       * Test case: EPMLSOPKET-1376, 1384, 1393, 1399, 1407, 1413, 1419, 1425, 1431, 1440, 1447, 1454, 2241, 2247
       */
      const chainSizeWithBond = 5;
      const chainSizeWithoutBondAfterUndo = 4;
      const chainSizeAfterMultipleEditing = 6;
      await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);
      await LeftToolbar(page).chain();
      await moveMouseToTheMiddleOfTheScreen(page);
      point = await getCoordinatesOfTheMiddleOfTheScreen(page);
      await dragMouseTo(page, point.x + DELTA, point.y);

      await CommonLeftToolbar(page).bondTool(bondType);

      await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).click();

      const chainSize = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(chainSize).toEqual(chainSizeWithBond);

      await CommonTopLeftToolbar(page).undo();

      const chainSizeAfterUndo = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(chainSizeAfterUndo).toEqual(chainSizeWithoutBondAfterUndo);

      await getAtomLocator(page, { atomLabel: 'C', atomId: 1 }).click();

      await getAtomLocator(page, { atomLabel: 'C', atomId: 3 }).click();

      const editedChain = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(editedChain).toEqual(chainSizeAfterMultipleEditing);

      await CommonTopLeftToolbar(page).undo();

      const editedChainUndo = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(editedChainUndo).toEqual(chainSizeWithBond);

      await CommonTopLeftToolbar(page).undo();

      const editedChainUndoTwice = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(editedChainUndoTwice).toEqual(chainSizeWithoutBondAfterUndo);

      await CommonTopLeftToolbar(page).redo();

      const editedChainRedo = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(editedChainRedo).toEqual(chainSizeWithBond);

      await CommonTopLeftToolbar(page).redo();

      const editedChainRedoTwice = await page.evaluate(() => {
        return globalThis.window.ketcher.editor.struct().bonds.size;
      });
      expect(editedChainRedoTwice).toEqual(chainSizeAfterMultipleEditing);
      await takeEditorScreenshot(page);
      await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);
      await CommonTopLeftToolbar(page).clearCanvas();
    });

    test(`Check highlight absence after ${bondTypeName} Bond creation`, async () => {
      /**
       *  Test cases: EPMLSOPKET-1374, 1382, 1391, 1397, 1405, 1411, 1417, 1423, 1429, 1438, 1445, 1452, 2239, 2245
       */
      await CommonLeftToolbar(page).bondTool(bondType);
      await clickInTheMiddleOfTheCanvas(page);
      await takeEditorScreenshot(page);
      await CommonTopLeftToolbar(page).clearCanvas();
    });

    test.describe('Saving and rendering', () => {
      /**
       *   Test cases: EPMLSOPKET-1378, 1386, 1395, 1401, 1409, 1415, 1421, 1427, 1433, 1442, 1449, 1456, 2243, 2249
       */
      const fileName = `Molfiles-V2000/saving-and-rendering-${bondTypeName}-bond-(refactored).mol`;
      test(`${bondTypeName}: Save to file`, async () => {
        await CommonLeftToolbar(page).bondTool(bondType);
        await clickOnCanvas(page, -200, 0, { from: 'pageCenter' });
        await clickInTheMiddleOfTheCanvas(page);
        await CommonTopLeftToolbar(page).saveFile();
        await SaveStructureDialog(page).save();
      });

      test(`${bondTypeName}: Open and edit`, async () => {
        await openFileAndAddToCanvas(page, fileName);
        await LeftToolbar(page).reactionPlusTool();
        await clickOnCanvas(page, 200, 0, { from: 'pageCenter' });
      });
    });

    test(`Check that ${bondTypeName} bond between atoms are centered and drawn symmetrically`, async () => {
      /**
       *Test case: EPMLSOPKET-16931
       *Description: Check that Bonds between atoms are centered and drawn symmetrically
       */
      await CommonLeftToolbar(page).bondTool(bondType);
      await clickInTheMiddleOfTheCanvas(page);
    });
  }
});

test.describe(`Bond tool (copy-paste):`, () => {
  for (const bondType of Object.values(MicroBondTool)) {
    let point: { x: number; y: number };

    const bondTypeName = Object.entries(MicroBondTool).find(
      ([, enumValue]) => enumValue === bondType,
    )?.[0];

    test(
      `Manipulations with ${bondTypeName} (refactored)`,
      {
        tag: ['@FlakyTest'],
      },
      async () => {
        /**
         * Test case: EPMLSOPKET-1377, 1385, 1394, 1400, 1408, 1414, 1420 1426, 1432, 1441, 1448, 1455, 2242, 2248
         */
        test.setTimeout(120000);
        point = await getCoordinatesOfTheMiddleOfTheScreen(page);

        await CommonLeftToolbar(page).bondTool(bondType);
        await clickInTheMiddleOfTheCanvas(page);

        await CommonLeftToolbar(page).areaSelectionTool(
          SelectionToolType.Rectangle,
        );

        await moveMouseToTheMiddleOfTheScreen(page);
        await dragMouseTo(page, point.x + 100, point.y);
        await CommonTopLeftToolbar(page).undo();

        await CommonLeftToolbar(page).areaSelectionTool(
          SelectionToolType.Rectangle,
        );

        const boundingBox = await getBondLocator(page, {}).boundingBox();
        if (boundingBox) {
          point = {
            x: boundingBox.x + boundingBox.width / 2,
            y: boundingBox.y + boundingBox.height / 2,
          };
        }

        await clickOnCanvas(page, point.x, point.y, {
          waitForRenderTimeOut: 100,
          from: 'pageTopLeft',
        });

        await copyFromCanvasToClipboardByKeyboard(page);
        await pasteFromClipboardToCanvasByKeyboard(page);

        await clickOnCanvas(page, point.x + 100, point.y, {
          waitForRenderTimeOut: 100,
        });
        await CommonTopLeftToolbar(page).undo();

        await clickInTheMiddleOfTheCanvas(page);
        await cutFromCanvasToClipboardByKeyboard(page);
        await pasteFromClipboardToCanvasByKeyboard(page);
        await clickOnCanvas(page, point.x + 100, point.y, {
          waitForRenderTimeOut: 100,
        });
        await CommonTopLeftToolbar(page).undo();
        await CommonTopLeftToolbar(page).undo();

        await CommonLeftToolbar(page).erase();
        await clickInTheMiddleOfTheCanvas(page);

        await CommonTopLeftToolbar(page).undo();

        await RightToolbar(page).clickAtom(Atom.Oxygen);
        await getAtomLocator(page, { atomLabel: 'C' })
          .first()
          .click({ force: true });

        await CommonTopLeftToolbar(page).undo();

        await BottomToolbar(page).clickRing(RingButton.Cyclohexane);
        await getAtomLocator(page, { atomLabel: 'C' })
          .nth(1)
          .click({ force: true });

        await takeEditorScreenshot(page);
      },
    );
  }
});

test.describe('Bond Tool', () => {
  const toolsForTest: MicroBondTool[] = [
    MicroBondTool.Single,
    MicroBondTool.Double,
    MicroBondTool.Triple,
  ];

  for (const tool of toolsForTest) {
    test(`Functional Group with attach ${tool}`, async () => {
      /**
       *Test case: EPMLSOPKET-10086
       *Description: A bond is added to a contracted functional group and form a bond
       */
      await BottomToolbar(page).structureLibrary();
      await StructureLibraryDialog(page).selectFunctionalGroup(
        FunctionalGroupsTabItems.Boc,
      );
      await clickInTheMiddleOfTheCanvas(page);
      await CommonLeftToolbar(page).bondTool(tool);
      await clickInTheMiddleOfTheCanvas(page);
      await takeEditorScreenshot(page);
    });

    test(`Creating two (or more) connected ${tool} bonds`, async () => {
      /**
       * Test cases: EPMLSOPKET - 2920/2921
       */
      await clickInTheMiddleOfTheCanvas(page);
      await CommonLeftToolbar(page).bondTool(tool);
      await clickInTheMiddleOfTheCanvas(page);
      await clickInTheMiddleOfTheCanvas(page);
      await takeEditorScreenshot(page);
    });
  }

  test('Drop down list: verification', async () => {
    /**
     *Test case: EPMLSOPKET-1366
     *Description: Drop down list: verification
     */
    await page.keyboard.press('1');
    await CommonLeftToolbar(page).expandBondSelectionDropdown();
    await takeEditorScreenshot(page);
  });

  test('Hot keys', async () => {
    /**
     *Test case: EPMLSOPKET-1368
     *Description: Bond Tool - Hot keys
     */
    const hotKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit0'];
    await page.keyboard.press('Escape');
    await clickInTheMiddleOfTheCanvas(page);
    for (const [index, hotKey] of hotKeys.entries()) {
      // Delay prevents the search field from opening after the hotkey press
      // (otherwise the main window is blocked and the panel tools can't be selected)
      if (index > 0) {
        await page.waitForTimeout(1 * 1000);
      }

      await page.keyboard.press(hotKey);
      await takeLeftToolbarScreenshot(page);
    }
    await takeEditorScreenshot(page);
  });

  test('Adding custom s-groups to bonds correctly selects bonds', async () => {
    /**
     *Test case: EPMLSOPKET-8940
     *Description: Bond Tool - Adding custom s-groups to bonds correctly selects bonds
     */
    await drawBenzeneRing(page);
    await LeftToolbar(page).sGroup();
    await getBondLocator(page, { bondId: 7 }).click({ force: true });
    await takeEditorScreenshot(page);
    await SGroupPropertiesDialog(page).cancel();
  });

  test('Drawing bonds in one direction does not change the bond created in the other direction', async () => {
    /**
     *Test case: EPMLSOPKET-8922
     *Description: Bond Tool - Drawing bonds in one direction does not change the bond created in the other direction
     */
    const point = { x: -50, y: 0 };
    const atomToolbar = RightToolbar(page);

    await atomToolbar.clickAtom(Atom.Nitrogen);
    await clickInTheMiddleOfTheCanvas(page);

    await atomToolbar.clickAtom(Atom.Oxygen);
    await clickOnCanvas(page, point.x, point.y, { from: 'pageCenter' });
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await getAtomLocator(page, { atomLabel: 'N' }).first().hover({
      force: true,
    });
    await page.mouse.down();
    await getAtomLocator(page, { atomLabel: 'O' }).first().hover({
      force: true,
    });
    await waitForRender(
      page,
      async () => {
        await page.mouse.up();
      },
      200,
    );
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Double);
    await takeEditorScreenshot(page);

    await getAtomLocator(page, { atomLabel: 'O' }).first().hover({
      force: true,
    });
    await page.mouse.down();
    await getAtomLocator(page, { atomLabel: 'N' }).first().hover({
      force: true,
    });
    await waitForRender(
      page,
      async () => {
        await page.mouse.up();
      },
      200,
    );
    await takeEditorScreenshot(page);
  });

  test('Connecting two atoms with Double Bond and rotate', async () => {
    /**
     *Test case: EPMLSOPKET-10098
     *Description: Bond Tool - Connecting two atoms with Double Bond and rotate
     */
    const point1 = { x: -50, y: 0 };
    const yDelta = 100;
    const atomToolbar = RightToolbar(page);

    await atomToolbar.clickAtom(Atom.Nitrogen);
    await clickInTheMiddleOfTheCanvas(page);

    await atomToolbar.clickAtom(Atom.Oxygen);
    await clickOnCanvas(page, point1.x, point1.y, { from: 'pageCenter' });
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await getAtomLocator(page, { atomLabel: 'N' }).first().hover({
      force: true,
    });
    await page.mouse.down();
    await getAtomLocator(page, { atomLabel: 'O' }).first().hover({
      force: true,
    });
    await waitForRender(
      page,
      async () => {
        await page.mouse.up();
      },
      200,
    );
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Double);
    await getAtomLocator(page, { atomLabel: 'O' }).first().hover({
      force: true,
    });
    await page.mouse.down();
    await getAtomLocator(page, { atomLabel: 'N' }).first().hover({
      force: true,
    });
    await waitForRender(
      page,
      async () => {
        await page.mouse.up();
      },
      200,
    );
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const point2 = await getAtomLocator(page, { atomLabel: 'N' })
      .first()
      .boundingBox();
    if (point2) {
      await page.mouse.move(point2.x, point2.y);
      const coordinatesWithShift = point2.y + yDelta;
      await dragMouseTo(page, point2.x, coordinatesWithShift);
    }
    await takeEditorScreenshot(page);
  });

  test('Multiple bond editing not changes bond types to all selected bonds', async () => {
    /**
     *Test case: EPMLSOPKET-11853
     *Description: Bond Tool - Multiple bond editing not changes bond types to all selected bonds
     */
    const point = { x: -200, y: -200 };
    const { x, y } = await getCoordinatesOfTheMiddleOfTheScreen(page);
    await openFileAndAddToCanvas(page, 'KET/ketcher-42.ket');
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await clickOnCanvas(page, point.x, point.y, { from: 'pageCenter' });
    await dragMouseTo(page, x + 50, y);
    await takeEditorScreenshot(page);
    const point1 = await getBondLocator(page, { bondId: 13 });
    await ContextMenu(page, point1).click(MicroBondOption.EditSelectedBonds);
    await BondPropertiesDialog(page).selectBondTopology(
      BondTopologyOption.Ring,
    );
    await BondPropertiesDialog(page).apply();
    await takeEditorScreenshot(page);
  });

  test('Add new bonds to the same atom', async () => {
    /**
     *Test case: EPMLSOPKET-16888
     *Description: Bond Tool - Add new bonds to the same atom
     */
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Double);
    await clickInTheMiddleOfTheCanvas(page);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
  });

  test('Change the type of bond by clicking on bond', async () => {
    /**
     *Test case: EPMLSOPKET-16887
     *Description: Bond Tool - Change the type of bond by clicking on bond
     */
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await clickInTheMiddleOfTheCanvas(page);
    await takeEditorScreenshot(page);
    await getBondLocator(page, { bondId: 0 }).click({ force: true });
    await takeEditorScreenshot(page);
  });

  test('Allow for stereo-bonds (up and down) to be a bond between AA and LGA for KET format', async () => {
    test.setTimeout(150_000);
    /*
     * Test case: https://github.com/epam/ketcher/issues/8254
     * Requirements:
     * - If the stereo-bond has the LGA at the narrow end, it should be treated as a simple single bond.
     * - If only one AP has a stereo bond between LGA and AA, and the narrow end of the bond is at the AA,
     * the bond between the monomers should remain be that stereo-bond with the same AA at the narrow end.
     * - If both APs have a stereo bond between LGA and AA, and the narrow ends of the bonds are at the AAa, the bond between the monomers should be a simple single bond.
     * Expected result: The schema with different connection should save in KET format
     */

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/stereo-bonds-between-aa-lga.ket',
    );
    await IndigoFunctionsToolbar(page).layout();
    await verifyFileExport(
      page,
      'KET/stereo-bonds-between-aa-lga-expected.ket',
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/stereo-bonds-between-aa-lga-expected.ket',
    );
    await CommonTopRightToolbar(page).setZoomInputValue('50');
    await takeElementScreenshot(page, getAtomLocator(page, { atomId: 90 }), {
      padding: 240,
    });
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopRightToolbar(page).setZoomInputValue('50');
    await takeElementScreenshot(
      page,
      getMonomerLocator(page, { monomerId: 467 }),
      {
        padding: 215,
      },
    );
    await CommonTopLeftToolbar(page).clearCanvas();
    await openFileAndAddToCanvasMacro(
      page,
      'KET/stereo-bonds-between-aa-lga-expected.ket',
    );
    await CommonTopRightToolbar(page).setZoomInputValue('50');
    await takeElementScreenshot(
      page,
      getMonomerLocator(page, { monomerId: 617 }),
      {
        padding: 215,
      },
    );
  });
});

for (const bondTool of Object.values(MicroBondTool)) {
  /*
   *   Test cases: EPMLSOPKET-1367, 2271,
   */
  const bondTypeName = Object.entries(MicroBondTool).find(
    ([, enumValue]) => enumValue === bondTool,
  )?.[0];

  test(`${bondTypeName} tool: verification`, async () => {
    const commonLeftToolbar = CommonLeftToolbar(page);

    await CommonLeftToolbar(page).expandBondSelectionDropdown();
    const button = page.getByTestId(bondTool);
    await expect(button).toHaveAttribute('title', buttonIdToTitle[bondTool]);
    await commonLeftToolbar.handTool();
  });
}
test('Aromatic - Ring inside the cycle structure', async () => {
  /**
   *Test case: EPMLSOPKET-1436
   *Description: Aromatic Bond tool - Ring inside the cycle structure
   */
  await BottomToolbar(page).clickRing(RingButton.Cyclohexane);
  await clickInTheMiddleOfTheCanvas(page);
  await CommonLeftToolbar(page).bondTool(MicroBondTool.Aromatic);
  const bondIds = [11, 6, 7, 8, 9, 10];
  let i = 0;
  while (i < bondIds.length) {
    await getBondLocator(page, { bondId: bondIds[i] }).click({ force: true });
    i++;
  }
  await takeEditorScreenshot(page);
  await IndigoFunctionsToolbar(page).dearomatize();
  await takeEditorScreenshot(page);
  await IndigoFunctionsToolbar(page).aromatize();
  await takeEditorScreenshot(page);
});

test('Allow for stereo-bonds (up and down) to be a bond between AA and LGA for PNG and SVG format', async () => {
  test.setTimeout(150_000);
  /*
   * Test case: https://github.com/epam/ketcher/issues/8254
   * Requirements:
   * - If the stereo-bond has the LGA at the narrow end, it should be treated as a simple single bond.
   * - If only one AP has a stereo bond between LGA and AA, and the narrow end of the bond is at the AA,
   * the bond between the monomers should remain be that stereo-bond with the same AA at the narrow end.
   * - If both APs have a stereo bond between LGA and AA, and the narrow ends of the bonds are at the AAa, the bond between the monomers should be a simple single bond.
   * Expected result: The schema with different connection should save in PNG and SVG format
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/stereo-bonds-between-aa-lga.ket',
  );
  await IndigoFunctionsToolbar(page).layout();
  await verifyPNGExport(page);
  await verifySVGExport(page);
  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
  await verifySVGExport(page);
});
