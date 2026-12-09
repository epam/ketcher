import { expect, Page, test } from '@fixtures';
import {
  openFileAndAddToCanvas,
  clickInTheMiddleOfTheCanvas,
  dragMouseTo,
  takeEditorScreenshot,
  waitForRender,
  cutFromCanvasToClipboardByKeyboard,
  pasteFromClipboardToCanvasByKeyboard,
  copyFromCanvasToClipboardByKeyboard,
  clickOnCanvas,
  getCachedBodyCenter,
  keyboardPressOnCanvas,
  dragMouseAndMoveTo,
  moveMouseAway,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import { RightToolbar } from '@tests/pages/molecules/RightToolbar';
import { Atom } from '@tests/pages/constants/atoms/atoms';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { MicroBondTool } from '@tests/pages/constants/bondSelectionTool/Constants';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import { RGroupType } from '@tests/pages/constants/rGroupSelectionTool/Constants';
import { ArrowTool } from '@tests/pages/constants/arrowSelectionTool/Constants';
import { ReactionMappingType } from '@tests/pages/constants/reactionMappingTool/Constants';
import { ShapeType } from '@tests/pages/constants/shapeSelectionTool/Constants';
import { BottomToolbar } from '@tests/pages/molecules/BottomToolbar';
import { RingButton } from '@tests/pages/constants/ringButton/Constants';
import {
  contractAbbreviation,
  expandAbbreviation,
  removeAbbreviation,
} from '@utils/sgroup/helpers';
import {
  FunctionalGroupsTabItems,
  TabSection,
} from '@tests/pages/constants/structureLibraryDialog/Constants';
import { StructureLibraryDialog } from '@tests/pages/molecules/canvas/StructureLibraryDialog';
import { getAbbreviationLocator } from '@utils/canvas/s-group-signes/getAbbreviationLocator';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { AtomsSetting } from '@tests/pages/constants/settingsDialog/Constants';
import { setSettingsOption } from '@tests/pages/molecules/canvas/SettingsDialog';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { SuperatomOption } from '@tests/pages/constants/contextMenu/Constants';
import { EditAbbreviationDialog } from '@tests/pages/molecules/canvas/EditAbbreviation';
import { waitForItemsToMergeInitialization } from '@utils/common/loaders/waitForRender';
import { RotationTool } from '@tests/pages/common/canvas/RotationTool';
import { AbbreviationPreviewTooltip } from '@tests/pages/molecules/canvas/AbbreviationPreviewTooltip';

test.describe('Templates - Functional Group Tools', () => {
  let page: Page;
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });
  test.afterAll(async ({ closePage }) => {
    await closePage();
  });
  test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

  test('Add a Bond to a contracted Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-10086
    Description: A bond is added to a contracted functional group and form a bond
    */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Add a Chain to a contracted Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-10087
    Description: A chain is added to a contracted functional group and form a bond
    */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.FMOC,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await LeftToolbar(page).chain();
    await dragMouseAndMoveTo(page, 300);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Fragment Selection of expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2889
    Description: All the Functional Group elements are selected and highlighted on the canvas
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Structure,
    );
    await getAtomLocator(page, { atomLabel: 'C', atomId: 18 }).click({
      force: true,
    });
    await takeEditorScreenshot(page);
  });

  test('Rotate of expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2900
    Description: All elements of the Functional Group are rotated
   */
    const COORDINATES_TO_PERFORM_ROTATION = {
      x: 20,
      y: 160,
    };
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await selectAllStructuresOnCanvas(page);

    await RotationTool(page).moveRotationHandleTo(
      COORDINATES_TO_PERFORM_ROTATION,
    );
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Rotate Tool (FG + Other structures)', async () => {
    /*
    Test case: EPMLSOPKET-3935
    Description: The selected Functional Group is rotated. Benzene ring is rotated.
   */
    const COORDINATES_TO_PERFORM_ROTATION = {
      x: 20,
      y: 160,
    };
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/expand-functional-group-with-benzene.mol',
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await selectAllStructuresOnCanvas(page);

    await RotationTool(page).moveRotationHandleTo(
      COORDINATES_TO_PERFORM_ROTATION,
    );
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Add Charge to the Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2913
    Description: EDIT ABBREVIATION window appears after click by Charge on expanded FG.
    After click Remove abbreviation in modal window user can add Charge to structure.
   */
    await openFileAndAddToCanvas(page, 'Molfiles-V2000/expanded-fg-CO2Et.mol');

    await LeftToolbar(page).chargeMinus();
    await clickInTheMiddleOfTheCanvas(page);
    await EditAbbreviationDialog(page).removeAbbreviation();

    await LeftToolbar(page).chargePlus();
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Dragging a selected Functional Group not duplicates it', async () => {
    /*
    Test case: EPMLSOPKET-8938
    Description: A duplicate is not created, the original Functional Group is dragged with the cursor
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CO2Et,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await dragMouseAndMoveTo(page, 300);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Add Bond to the expanded Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2908
    Description: EDIT ABBREVIATION window appears after click by Bond on expanded FG.
    After click Remove abbreviation in modal window user can add Bond to structure.
   */
    await openFileAndAddToCanvas(page, 'Molfiles-V2000/expanded-fg-CO2Et.mol');

    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await clickInTheMiddleOfTheCanvas(page, 'left', {
      waitForRenderTimeOut: 50,
    });
    await EditAbbreviationDialog(page).removeAbbreviation();
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Add Chain to the expanded Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2910
    Description: EDIT ABBREVIATION window appears after click by Chain on expanded FG.
    After click Remove abbreviation in modal window user can add Chain to structure.
   */
    await openFileAndAddToCanvas(page, 'Molfiles-V2000/expanded-fg-CO2Et.mol');

    await LeftToolbar(page).chain();
    await clickInTheMiddleOfTheCanvas(page);
    await EditAbbreviationDialog(page).removeAbbreviation();
    await getAtomLocator(page, { atomLabel: 'O', atomId: 7 }).click({
      force: true,
    });
    await dragMouseTo(page, 650, 650);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Add Atom to the expanded Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2911
    Description: EDIT ABBREVIATION window appears after click by Chain on expanded FG.
    After click Remove abbreviation in modal window user can add Chain to structure.
   */
    const atomToolbar = RightToolbar(page);
    await openFileAndAddToCanvas(page, 'Molfiles-V2000/expanded-fg-CO2Et.mol');

    await atomToolbar.clickAtom(Atom.Nitrogen);
    await clickInTheMiddleOfTheCanvas(page);
    await EditAbbreviationDialog(page).removeAbbreviation();
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Remove Abbreviation and Undo/Redo action for Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2907
    Description: A modal window appears. Window contains two options: 'Expand Abbreviation', 'Remove Abbreviation'.
    FG is removed (ungrouped and displayed in expanded view).
    FG is contracted.
    FG is removed (ungrouped and displayed in expanded view).
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CO2Et,
    );
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await removeAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'CO2Et' }).first(),
    );
    await CommonTopLeftToolbar(page).undo();
    await CommonLeftToolbar(page).areaSelectionTool();
    await CommonTopLeftToolbar(page).redo();
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });
});

test.describe('Templates - Functional Group Tools2', () => {
  let page: Page;
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });
  test.afterAll(async ({ closePage }) => {
    await closePage();
  });
  test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

  test('EDIT ABBREVIATION window appears after click on expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2909
    Description: EDIT ABBREVIATION window appears after click by Bond tool on expanded FG and
    after click Cancel in modal window FG still have brackets.
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );
    await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);

    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 0 }).click();
    await takeEditorScreenshot(page);

    await EditAbbreviationDialog(page).cancel();
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Vertical Flip of expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2928
    Description: If only FG is selected then only
    FG is flipped 180 degrees in the vertical direction;
    If nothing is selected then all the structures
    on the canvas are flipped 180 degrees in the vertical direction
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/expand-functional-group-with-benzene.mol',
    );
    await selectAllStructuresOnCanvas(page);
    await RotationTool(page).flipVertically();

    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    await RotationTool(page).flipVertically();
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Horizontal Flip of expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2928
    Description: If only FG is selected then only
    FG is flipped 180 degrees in the horizontal direction;
    If nothing is selected then all the structures
    on the canvas are flipped 180 degrees in the horizontal direction
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/expand-functional-group-with-benzene.mol',
    );

    await selectAllStructuresOnCanvas(page);
    await RotationTool(page).flipHorizontally();

    await CommonLeftToolbar(page).handTool();
    await takeEditorScreenshot(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await RotationTool(page).flipHorizontally();
    await CommonLeftToolbar(page).handTool();
    await takeEditorScreenshot(page);
  });

  test('Erase of contracted and expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2901
    Description: Contracted Functional Group is removed after click with Erase tool;
    Expanded Functional Group is removed if were selected by Rectangle selection;
    EDIT ABBREVIATION window appears if click by Erase tool on expanded FG without selection.
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await CommonLeftToolbar(page).erase({ timeOut: 0 });
    await getAbbreviationLocator(page, { name: 'Boc' }).first().click();

    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await CommonTopLeftToolbar(page).undo();
    await getAbbreviationLocator(page, { name: 'Boc' }).first().click();
    await CommonLeftToolbar(page).erase();
    await takeEditorScreenshot(page);

    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );
    await selectAllStructuresOnCanvas(page);
    await RotationTool(page).delete();
    await takeEditorScreenshot(page);
  });

  test('Add Template to the Functional group', async () => {
    /*
    Test case: EPMLSOPKET-2912
    Description: EDIT ABBREVIATION window appears after click by Template on expanded FG.
    After click Remove abbreviation in modal window user can add Template to structure.
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );
    await setSettingsOption(page, AtomsSetting.DisplayCarbonExplicitly);

    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await ContextMenu(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 0 }),
    ).click(SuperatomOption.RemoveAbbreviation);

    await takeEditorScreenshot(page);

    await BottomToolbar(page).clickRing(RingButton.Cyclopentadiene);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 8 }).click();
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Expand/Contract/Remove Abbreviation of Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2914
    Description: 1)Functional group is expanded. 2)Functional group is contracted.
    3)Functional group is ungrouped and displayed in expanded view.
    The 'Remove Abbreviation' option does not remove the atoms and bonds.
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    const middleOfTheScreen = await getCachedBodyCenter(page);
    await expandAbbreviation(page, middleOfTheScreen);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await contractAbbreviation(page, middleOfTheScreen);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await removeAbbreviation(page, middleOfTheScreen);

    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Expand/Contract Abbreviation of Functional Group and Undo/Redo action', async () => {
    /*
    Test case: EPMLSOPKET-2904
    Description: 'Expand/Contract Abbreviation' button can work several times on the same FG.
    Undo/Redo actions are correct expand and contract Functional Group.
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CO2Et,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const middleOfTheScreen = await getCachedBodyCenter(page);
    await expandAbbreviation(page, middleOfTheScreen);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await contractAbbreviation(page, middleOfTheScreen);

    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await CommonTopLeftToolbar(page).undo();
    await CommonTopLeftToolbar(page).redo();
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Rectangle and Lasso Selection of expanded Functional Group', async () => {
    /*
    Test case: EPMLSOPKET-2888
    Description: All the Functional Group elements are selected and highlighted on the canvas
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);

    await CommonTopLeftToolbar(page).clearCanvas();

    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-expanded.mol',
    );

    await CommonLeftToolbar(page).areaSelectionTool(SelectionToolType.Lasso);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Expand Functional Group on a structure', async () => {
    /*
    Test case: EPMLSOPKET-2917
    Description: Functional Group is expanded on a Benzene ring. No overlapping.
   */
    await openFileAndAddToCanvas(page, 'Molfiles-V2000/benzene-bond-fg.mol');
    await expandAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'Boc' }),
    );
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Contract Functional Group on a structure', async () => {
    /*
    Test case: EPMLSOPKET-2918
    Description: Functional Group is contracted on a Benzene ring.
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/expanded-fg-benzene.mol',
    );
    const middleOfTheScreen = await getCachedBodyCenter(page);
    await contractAbbreviation(page, middleOfTheScreen);

    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Bond between Functional Group and structure not disappears after adding Functional Group again', async () => {
    /*
    Test case: EPMLSOPKET-10085
    Description: Added Functional Group replaces the existing one and the bond remains in place
   */
    const clickCoordines = {
      x1: 560,
      y1: 360,
      x2: 700,
      y2: 360,
    };

    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/benzene-with-two-bonds.mol',
    );
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CO2Et,
    );
    await clickOnCanvas(page, clickCoordines.x1, clickCoordines.y1, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CPh3,
    );
    await clickOnCanvas(page, clickCoordines.x2, clickCoordines.y2, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('The Functional Group is added to all top of the bonds', async () => {
    /*
    Test case: EPMLSOPKET-8927
    Description: The Functional Group is added to all bonds without errors and distortions
   */
    const COORDS_CLICK = {
      x1: 560,
      y1: 330,
      x2: 650,
      y2: 280,
      x3: 720,
      y3: 320,
      x4: 720,
      y4: 400,
      x5: 650,
      y5: 450,
      x6: 560,
      y6: 400,
    };

    await openFileAndAddToCanvas(page, 'Molfiles-V2000/benzene-with-bonds.mol');
    await clickInTheMiddleOfTheCanvas(page);
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Ac,
    );
    await clickOnCanvas(page, COORDS_CLICK.x2, COORDS_CLICK.y2, {
      from: 'pageTopLeft',
    });
    await clickOnCanvas(page, COORDS_CLICK.x3, COORDS_CLICK.y3, {
      from: 'pageTopLeft',
    });
    await clickOnCanvas(page, COORDS_CLICK.x1, COORDS_CLICK.y1, {
      from: 'pageTopLeft',
    });
    await clickOnCanvas(page, COORDS_CLICK.x4, COORDS_CLICK.y4, {
      from: 'pageTopLeft',
    });
    await clickOnCanvas(page, COORDS_CLICK.x5, COORDS_CLICK.y5, {
      from: 'pageTopLeft',
    });
    await clickOnCanvas(page, COORDS_CLICK.x6, COORDS_CLICK.y6, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });

  test('Functional Group replaced by atom', async () => {
    /*
    Test case: EPMLSOPKET-3994
    Description: The FG is replaced by Nitrogen atom
   */
    const atomToolbar = RightToolbar(page);
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.FMOC,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await atomToolbar.clickAtom(Atom.Nitrogen);
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).areaSelectionTool();
    await takeEditorScreenshot(page);
  });
});

test.describe('Templates - Functional Group Tools3', () => {
  let page: Page;
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });
  test.afterAll(async ({ closePage }) => {
    await closePage();
  });
  test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

  test('Filtering Functional Groups', async () => {
    /*
    Test case: EPMLSOPKET-2930
    Description: All FG's which contain symbols 'C2' are displayed on FG's window.
    All FG's which contain symbols 'Y' are displayed on FG's window.
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).openTab(TabSection.FunctionalGroups);
    await StructureLibraryDialog(page).setSearchValue('C2');
    await StructureLibraryDialog(page).clickSearch();
    await takeEditorScreenshot(page);

    await StructureLibraryDialog(page).closeWindow();

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).setSearchValue('Y');
    await StructureLibraryDialog(page).clickSearch();
    await takeEditorScreenshot(page);
    await StructureLibraryDialog(page).closeWindow();
  });

  test('Expand/Remove abbreviation context menu with selected tools', async () => {
    /*
    Test case: EPMLSOPKET-3933
    Description:  Functional Group-Expand/Remove abbreviation context menu is shown
   */
    const timeout = 120_000;
    test.setTimeout(timeout);
    const atomToolbar = RightToolbar(page);
    const commonLeftToolbar = CommonLeftToolbar(page);
    const leftToolbar = LeftToolbar(page);
    const abbreviation = getAbbreviationLocator(page, {
      name: FunctionalGroupsTabItems.CO2Et,
    });
    const preview = AbbreviationPreviewTooltip(page);
    const contextMenu = ContextMenu(page, abbreviation);
    const takeContextMenuScreenshot = async () => {
      await moveMouseAway(page);
      await takeEditorScreenshot(page);
    };
    const openContextMenuAndCapturePreview = async () => {
      await abbreviation.hover();
      await expect(preview.window).toBeVisible();
      await clickInTheMiddleOfTheCanvas(page, 'right');
      await expect(contextMenu.contextMenuBody).toBeVisible();
      await expect(preview.window).toBeVisible();
      await expect(
        preview.abbreviationPreviewTooltipPicture.locator('svg'),
      ).toBeVisible();

      // The preview is asserted above. Capture the context menu on its own.
      const hidePreview = await page.addStyleTag({
        content:
          ':has(> [data-testid="monomer-preview-micro"]) { opacity: 0 !important; }',
      });
      try {
        await takeEditorScreenshot(page);
      } finally {
        await hidePreview.evaluate((style) => {
          style.parentNode?.removeChild(style);
        });
      }
    };

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CO2Et,
    );
    await clickInTheMiddleOfTheCanvas(page);

    await commonLeftToolbar.handTool();
    await commonLeftToolbar.areaSelectionDropdownButton.click();
    await openContextMenuAndCapturePreview();

    await commonLeftToolbar.eraseButton.click();
    await openContextMenuAndCapturePreview();

    await commonLeftToolbar.bondTool(MicroBondTool.Single);
    await openContextMenuAndCapturePreview();

    await leftToolbar.chain();
    await openContextMenuAndCapturePreview();

    await leftToolbar.chargePlus();
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.chargeMinus();
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.sGroup();
    await openContextMenuAndCapturePreview();

    await leftToolbar.selectRGroupTool(RGroupType.RGroupLabel);
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.selectArrowTool(ArrowTool.ArrowOpenAngle);
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.selectReactionMappingTool(
      ReactionMappingType.ReactionMapping,
    );
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.selectRGroupTool(RGroupType.RGroupLabel);
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await expect(contextMenu.contextMenuBody).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(contextMenu.contextMenuBody).toBeHidden();

    const shapeTools = leftToolbar.shapeToolsButton;
    await shapeTools.getByTestId(ShapeType.Ellipse).click();
    await expect(shapeTools).toHaveAttribute('data-is-selected', 'true');
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await leftToolbar.text();

    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await clickInTheMiddleOfTheCanvas(page, 'right');
    await takeContextMenuScreenshot();

    await atomToolbar.clickAtom(Atom.Nitrogen);
    await openContextMenuAndCapturePreview();
  });

  test('Expand/Contract/Remove Abbreviation with multiple FG', async () => {
    /*
    Test case: EPMLSOPKET-2902
    Description: 1) All selected FG's are expanded.
    2) All selected FG's are contracted. 3) All selected FG's abbreviations are removed.
   */
    const middleOfTheScreen = await getCachedBodyCenter(page);
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/contracted-fg-abbreviation.mol',
    );
    await selectAllStructuresOnCanvas(page);
    await expandAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'Boc' }),
    );
    await takeEditorScreenshot(page);
    // everything is selected
    await contractAbbreviation(page, middleOfTheScreen);
    await takeEditorScreenshot(page);
    // everything is selected
    await removeAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'CCl3' }),
    );
    await takeEditorScreenshot(page);
  });

  test('Save to SDF', async () => {
    /*
    Test case: EPMLSOPKET-2931
    Description: FG is downloaded ('ketcher-fg-tmpls.sdf' file). File contains all FG's from library
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).openTab(TabSection.FunctionalGroups);
    await StructureLibraryDialog(page).saveToSdf();
    await StructureLibraryDialog(page).closeWindow();
  });

  test('Check aromatize/dearomatize tool on FG', async () => {
    /*
    Test case: EPMLSOPKET-2954
    Description: Two FG's are added. Aromatize funcion is selected, nothing happens.
    Dearomatize function is selected, nothing happens.
    */
    const clickCoordines = {
      x1: 560,
      y1: 360,
      x2: 700,
      y2: 360,
    };

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Bn,
    );
    await clickOnCanvas(page, clickCoordines.x1, clickCoordines.y1, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickOnCanvas(page, clickCoordines.x2, clickCoordines.y2, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await expandAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'Bn' }),
    );

    await IndigoFunctionsToolbar(page).aromatize();
    await takeEditorScreenshot(page);

    await IndigoFunctionsToolbar(page).dearomatize();
    await takeEditorScreenshot(page);
  });

  test('Check layout and cleanup buttons tool on FG', async () => {
    /*
    Test case: EPMLSOPKET-2955
    Description: Two FG's are added,
    one Expanded and one Contracted.
    Layout button is selected, nothing happens.
    Clean Up button is selected, nothing happens.
    */

    const clickCoordines = {
      x1: 560,
      y1: 360,
      x2: 700,
      y2: 360,
    };

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.CCl3,
    );
    await clickOnCanvas(page, clickCoordines.x1, clickCoordines.y1, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();

    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.C2H5,
    );
    await clickOnCanvas(page, clickCoordines.x2, clickCoordines.y2, {
      from: 'pageTopLeft',
    });
    await CommonLeftToolbar(page).areaSelectionTool();

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await expandAbbreviation(
      page,
      getAbbreviationLocator(page, { name: 'CCl3' }),
    );

    await IndigoFunctionsToolbar(page).layout();
    await takeEditorScreenshot(page);

    await IndigoFunctionsToolbar(page).cleanUp();
    await takeEditorScreenshot(page);
  });

  test('Check structure on canvas when atom is hovered and Functional Group selected using hotkey', async () => {
    /*
    Test case: EPMLSOPKET-12970
    Description: Structure on canvas remains unchanged
   */
    await openFileAndAddToCanvas(page, 'KET/chain.ket');
    await getAtomLocator(page, { atomLabel: 'C', atomId: 9 }).hover({
      force: true,
    });
    await page.keyboard.press('Shift+f');
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickOnCanvas(page, 300, 300, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Hotkeys for atoms work on Functional Groups abbreviations', async () => {
    /*
    Test case: EPMLSOPKET-15503
    Description: Oxygen atoms replace a Functional Groups abbreviations on canvas
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickInTheMiddleOfTheCanvas(page);
    await keyboardPressOnCanvas(page, 'n');
    await takeEditorScreenshot(page);
  });

  test(
    // Consider review since test doesn't do that it should. Copied functional group doesn't attach to atom
    // Is that a bug?
    'Attach copied Functional Group to atoms of structure',
    {
      tag: ['@FlakyTest'],
    },
    async () => {
      /*
    Test case: EPMLSOPKET-16925
    Description: Can attach copied Functional Group to atoms of structure
   */
      await openFileAndAddToCanvas(
        page,
        'Molfiles-V2000/functional-group-and-benzene.mol',
      );
      await getAbbreviationLocator(page, { name: 'Boc' }).click();
      await copyFromCanvasToClipboardByKeyboard(page);
      await pasteFromClipboardToCanvasByKeyboard(page);
      await waitForItemsToMergeInitialization(page, async () => {
        await getAtomLocator(page, { atomLabel: 'C' }).first().click({
          force: true,
        });
      });
      await takeEditorScreenshot(page);
    },
  );

  test('Attach cutted Functional Group to atoms of structure', async () => {
    /*
    Test case: EPMLSOPKET-18058
    Description: Can attach cutted Functional Group to atoms of structure
    Test not working proberly right now. Bug https://github.com/epam/ketcher/issues/2660
   */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/functional-group-and-benzene.mol',
    );
    await waitForRender(page, async () => {
      await getAbbreviationLocator(page, { name: 'Boc' }).click();
    });
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await waitForRender(page, async () => {
      await getAtomLocator(page, { atomLabel: 'C', atomId: 13 }).click({
        force: true,
      });
    });
    await takeEditorScreenshot(page);
  });

  test('Contracted Functional Group in 3D Viewer', async () => {
    /*
    Test case: EPMLSOPKET-3938
    Description: Contracted Functional Group shown as expanded in 3D view
   */
    await BottomToolbar(page).structureLibrary();
    await StructureLibraryDialog(page).selectFunctionalGroup(
      FunctionalGroupsTabItems.Boc,
    );
    await clickInTheMiddleOfTheCanvas(page);
    await IndigoFunctionsToolbar(page).threeDViewer();
    await takeEditorScreenshot(page);
  });
});
