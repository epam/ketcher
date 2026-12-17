import { Page } from '@playwright/test';
import { test } from '@fixtures';
import {
  takeEditorScreenshot,
  openFileAndAddToCanvas,
  clickOnCanvas,
  openFileAndAddToCanvasAsNewProject,
  RxnFileFormat,
  MolFileFormat,
  deleteByKeyboardOnCanvas,
  dragTo,
  copyFromCanvasToClipboardByKeyboard,
  pasteFromClipboardToCanvasByKeyboard,
  cutFromCanvasToClipboardByKeyboard,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import {
  FileType,
  verifyFileExport,
} from '@utils/files/receiveFileComparisonData';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import { RightToolbar } from '@tests/pages/molecules/RightToolbar';
import { Atom } from '@tests/pages/constants/atoms/atoms';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { MicroBondTool } from '@tests/pages/constants/bondSelectionTool/Constants';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import { RGroupType } from '@tests/pages/constants/rGroupSelectionTool/Constants';
import { RingButton } from '@tests/pages/constants/ringButton/Constants';
import {
  PeriodicTableElement,
  TypeChoice,
} from '@tests/pages/constants/periodicTableDialog/Constants';
import { selectElementsFromPeriodicTable } from '@tests/pages/molecules/canvas/PeriodicTableDialog';
import {
  AttachmentPointsDialog,
  setAttachmentPoints,
} from '@tests/pages/molecules/canvas/AttachmentPointsDialog';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { selectExtendedTableElement } from '@tests/pages/molecules/canvas/ExtendedTableDialog';
import { ExtendedTableButton } from '@tests/pages/constants/extendedTableWindow/Constants';
import { BottomToolbar } from '@tests/pages/molecules/BottomToolbar';
import { RotationTool } from '@tests/pages/common/canvas/RotationTool';
import { erase } from '@utils/common/canvas/helpers';

let page: Page;
test.beforeAll(async ({ initMoleculesCanvas }) => {
  page = await initMoleculesCanvas();
});
test.afterAll(async ({ closePage }) => {
  await closePage();
});
test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

test.describe('Attachment Point Tool', () => {
  // test.beforeEach(async ({ page }) => {
  //   // await waitForPageInit(page);
  // });

  test('Attachment point dialog', async () => {
    /*
    Test case: EPMLSOPKET-1625
    Description: The Attachment Points dialog box is opened.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await LeftToolbar(page).selectRGroupTool(RGroupType.AttachmentPoint);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });
    await takeEditorScreenshot(page);
    await AttachmentPointsDialog(page).closeWindow();
  });

  test('Able to check any check-mark', async () => {
    /*
    Test case: EPMLSOPKET-1626
    Description: Check-mark are checked.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await LeftToolbar(page).selectRGroupTool(RGroupType.AttachmentPoint);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });
    await AttachmentPointsDialog(
      page,
    ).primaryAttachmentPointCheckbox.setChecked(true);
    await AttachmentPointsDialog(
      page,
    ).secondaryAttachmentPointCheckbox.setChecked(true);
    await takeEditorScreenshot(page);
    await AttachmentPointsDialog(page).closeWindow();
  });

  test('Rendering of Attachment points', async () => {
    /*
    Test case: EPMLSOPKET-1627
    Description: All four Attachment points added to atoms of chain.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 9 }),
      { primary: true },
    );
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { secondary: true },
    );
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 11 }),
      { primary: true, secondary: true },
    );
    await takeEditorScreenshot(page);
  });

  test('Undo/Redo actions', async () => {
    /*
    Test case: EPMLSOPKET-1628
    Description: All four Attachment points added to atoms of chain.
    Undo removes two attachment points and Redo puts them back.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 9 }),
      { primary: true },
    );
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { secondary: true },
    );
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 11 }),
      { primary: true, secondary: true },
    );

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).redo();
    }
    await takeEditorScreenshot(page);
  });

  test('Click cancel in dialog window', async () => {
    /*
    Test case: EPMLSOPKET-1629
    Description: Nothing is changed, the attachment points don't appear.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await LeftToolbar(page).selectRGroupTool(RGroupType.AttachmentPoint);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });
    await AttachmentPointsDialog(
      page,
    ).primaryAttachmentPointCheckbox.setChecked(true);
    await AttachmentPointsDialog(page).cancel();

    await takeEditorScreenshot(page);

    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });
    await AttachmentPointsDialog(
      page,
    ).secondaryAttachmentPointCheckbox.setChecked(true);
    await AttachmentPointsDialog(page).cancel();
    await takeEditorScreenshot(page);
  });

  test('Click not on atom', async () => {
    /*
    Test case: EPMLSOPKET-1630
    Description: The Attachment Point dialog box is not opened.
    */
    const clickToOutsideStructureX = 100;
    const clickToOutsideStructureY = 100;
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await LeftToolbar(page).selectRGroupTool(RGroupType.AttachmentPoint);
    await clickOnCanvas(
      page,
      clickToOutsideStructureX,
      clickToOutsideStructureY,
    );
    await takeEditorScreenshot(page);
  });

  test('Modify attachment point', async () => {
    /*
    Test case: EPMLSOPKET-1631
    Description: Primary attachment point is created on the selected atom.
    Previously created primary attachment point is changed with secondary attachment point.
    Previously modified attachment point is changed with primary attachment point.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: true },
    );
    await takeEditorScreenshot(page);

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: false, secondary: true },
    );
    await takeEditorScreenshot(page);

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: true, secondary: false },
    );
    await takeEditorScreenshot(page);
  });

  test('Remove attachment points', async () => {
    /*
    Test case: EPMLSOPKET-1632
    Description: User is able to remove the attachment points.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: false },
    );

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 11 }),
      { secondary: false },
    );

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 13 }),
      { primary: false, secondary: false },
    );
    await takeEditorScreenshot(page);
  });

  test('Modify atom with Attchment point (add atom)', async () => {
    /*
    Test case: EPMLSOPKET-1644
    Description: The attachment point's asterisk is colored with the same color as the atom symbol.
    */
    const atomToolbar = RightToolbar(page);

    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await atomToolbar.clickAtom(Atom.Nitrogen);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });

    await atomToolbar.clickAtom(Atom.Oxygen);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 11 }).click({
      force: true,
    });

    await atomToolbar.clickAtom(Atom.Sulfur);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 13 }).click({
      force: true,
    });
    await takeEditorScreenshot(page);
  });

  test('Modify atom with Attchment point (add Not List atom, Any Atom, Group Generics)', async () => {
    /*
    Test case: EPMLSOPKET-1644
    Description: The Not List atom, Any Atom, Group Generics is attached to attachment points.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await selectElementsFromPeriodicTable(page, TypeChoice.NotList, [
      PeriodicTableElement.U,
      PeriodicTableElement.Np,
      PeriodicTableElement.Pu,
    ]);

    await getAtomLocator(page, { atomLabel: 'C', atomId: 10 }).click({
      force: true,
    });

    await RightToolbar(page).anyAtom();
    await getAtomLocator(page, { atomLabel: 'C', atomId: 11 }).click({
      force: true,
    });

    await selectExtendedTableElement(page, ExtendedTableButton.G);
    await getAtomLocator(page, { atomLabel: 'C', atomId: 13 }).click({
      force: true,
    });
    await takeEditorScreenshot(page);
  });

  test('Create reaction with Attachment point', async () => {
    /*
    Test case: EPMLSOPKET-1647
    Description: Attachment points are created correctly if the reaction arrow 
    and plus sign(s) are present on the canvas.
    */
    await openFileAndAddToCanvas(page, 'KET/reaction-with-arrow-and-plus.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 20 }),
      { primary: true },
    );

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 18 }),
      { secondary: true },
    );

    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 22 }),
      { primary: true, secondary: true },
    );
    await takeEditorScreenshot(page);
  });

  test('Copy/Paste actions', async () => {
    /*
    Test case: EPMLSOPKET-1648
    Description: Pasted structures are displayed with correct attachment points.
    Undo/Redo actions for each step are correct.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 300, {
      from: 'pageTopLeft',
    });
    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Cut/Paste actions', async () => {
    /*
    Test case: EPMLSOPKET-1648
    Description: Pasted structures are displayed with correct attachment points.
    Undo/Redo actions for each step are correct.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 300, 300, {
      from: 'pageTopLeft',
    });

    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Copy/Paste reaction with Attachment point', async () => {
    /*
    Test case: EPMLSOPKET-1646
    Description: Pasted structures are displayed with the correct attachment points.
    */
    await openFileAndAddToCanvas(
      page,
      'KET/reaction-with-attachment-points.ket',
    );
    await selectAllStructuresOnCanvas(page);
    await copyFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 200, { from: 'pageTopLeft' });
    await takeEditorScreenshot(page);
  });

  test('Cut/Paste reaction with Attachment point', async () => {
    /*
    Test case: EPMLSOPKET-1646
    Description: Pasted structures are displayed with the correct attachment points.
    Undo/Redo actions for each step are correct.
    */
    await openFileAndAddToCanvas(
      page,
      'KET/reaction-with-attachment-points.ket',
    );
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await pasteFromClipboardToCanvasByKeyboard(page);
    await clickOnCanvas(page, 500, 200, { from: 'pageTopLeft' });

    await CommonTopLeftToolbar(page).undo();
    await takeEditorScreenshot(page, {
      maxDiffPixels: 1,
    });
    await CommonTopLeftToolbar(page).redo();
    await takeEditorScreenshot(page);
  });

  test('Save as *.mol file', async () => {
    /*
    Test case: EPMLSOPKET-1651
    Description: Structure with attachment points saved as .mol file
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');

    await verifyFileExport(
      page,
      'Molfiles-V2000/chain-with-attachment-points-expected.mol',
      FileType.MOL,
      MolFileFormat.v2000,
      [1],
    );
  });

  test('Click and Save as *.mol file', async () => {
    /*
    Test case: EPMLSOPKET-1747
    Description: Click the 'Save As' button, and click the 'Save' button.
    Open the saved *.mol file and edit it in any way.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');

    await verifyFileExport(
      page,
      'Molfiles-V2000/chain-with-attachment-points-expected.mol',
      FileType.MOL,
      MolFileFormat.v2000,
      [1],
    );
  });

  test('Save as *.mol file V3000', async () => {
    /*
     * Test case: EPMLSOPKET-1651
     * Description: Structure with attachment points saved as .mol file V3000
     */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await verifyFileExport(
      page,
      'Molfiles-V3000/chain-with-attachment-points-expectedV3000.mol',
      FileType.MOL,
      MolFileFormat.v3000,
    );
    await takeEditorScreenshot(page);
  });

  test('Save as *.rxn file', async () => {
    /*
    Test case: EPMLSOPKET-1652
    Description: Structure with attachment points saved as .rxn file
    */
    await openFileAndAddToCanvas(page, 'KET/reaction-with-arrow-and-plus.ket');
    await verifyFileExport(
      page,
      'Rxn-V2000/reaction-with-arrow-and-plus-expected.rxn',
      FileType.RXN,
      RxnFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Rxn-V2000/reaction-with-arrow-and-plus-expected.rxn',
    );
    await takeEditorScreenshot(page);
  });

  test('Click and Save as *.rxn file', async () => {
    /*
    Test case: EPMLSOPKET-1748
    Description: Click the 'Save As' button and click the 'Save' button.
    Open the saved *.rxn file and edit it in any way.
    */
    await openFileAndAddToCanvas(page, 'KET/reaction-with-arrow-and-plus.ket');
    await verifyFileExport(
      page,
      'Rxn-V2000/reaction-with-arrow-and-plus-expected.rxn',
      FileType.RXN,
      RxnFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Rxn-V2000/reaction-with-arrow-and-plus-expected.rxn',
    );
    await takeEditorScreenshot(page);
  });

  test('Save as *.rxn file V3000', async () => {
    /*
     * IMPORTANT: Test fails because we have bug https://github.com/epam/Indigo/issues/2490
     * Test case: EPMLSOPKET-1652
     * Description: Structure with attachment points saved as .rxn file V3000
     */
    await openFileAndAddToCanvas(page, 'KET/reaction-with-arrow-and-plus.ket');
    await verifyFileExport(
      page,
      'Rxn-V3000/reaction-with-arrow-and-plus-expectedV3000.rxn',
      FileType.RXN,
      RxnFileFormat.v3000,
    );
    await takeEditorScreenshot(page);
  });

  test('Save as *.smi file', async () => {
    /*
    Test case: EPMLSOPKET-1653
    Description: Structure with attachment points saved as .smi file
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await verifyFileExport(
      page,
      'SMILES/chain-with-attachment-points-expected.smi',
      FileType.SMILES,
    );
    await takeEditorScreenshot(page);
  });

  test('Click and Save as *.smi file', async () => {
    /*
    Test case: EPMLSOPKET-1749
    Description: Click the 'Save As' button, save as Smiles file ('Daylight SMILES' format).
    Open the saved *.smi file and edit it in any way.
    Click the 'Save As' button, save as InChi file.
    Open the saved *.inchi file and edit it in any way.
    Click the 'Save As' button, save as CML file.
    Open the saved *.cml file and edit it in any way.
    */
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await verifyFileExport(
      page,
      'SMILES/chain-with-attachment-points-expected.smi',
      FileType.SMILES,
    );
    await takeEditorScreenshot(page);
  });

  test('Rotate structure with attachment points', async () => {
    /*
    Test case: EPMLSOPKET-1670
    Description: Structure with attachment points is rotated correctly. Structure rotated 90 degrees counterclockwise.
   */
    const COORDINATES_TO_PERFORM_ROTATION = {
      x: 20,
      y: 160,
    };
    await openFileAndAddToCanvas(page, 'KET/chain-with-attachment-points.ket');
    await selectAllStructuresOnCanvas(page);

    await RotationTool(page).moveRotationHandleTo(
      COORDINATES_TO_PERFORM_ROTATION,
    );
    await takeEditorScreenshot(page);
  });

  test('Drag atoms consist attachment points', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: With selection tool click the atom with attachment point(s) and drag selected atom.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    await dragTo(page, getAtomLocator(page, { atomId: 2 }), {
      x: 520,
      y: 450,
    });
    await dragTo(page, getAtomLocator(page, { atomId: 6 }), {
      x: 670,
      y: 450,
    });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('Delete the atom with attachment point(s) with Erase tool.', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: With erase tool click the atom with attachment point(s) and delete selected atom.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );

    await erase(page, getAtomLocator(page, { atomId: 2 }));
    await erase(page, getAtomLocator(page, { atomId: 6 }));
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('Delete the atom with attachment point(s) with hotkey.', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: Hotkey click the atom with attachment point(s) delete selected atom.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );

    await CommonLeftToolbar(page).erase({ timeout: 0 });
    await getAtomLocator(page, { atomId: 2 }).hover();
    await deleteByKeyboardOnCanvas(page);

    await getAtomLocator(page, { atomId: 6 }).hover();
    await deleteByKeyboardOnCanvas(page);

    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('Select any Atom from Atom Palette, press the atom with attachment point and drag.', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: New bond is created, the attachment point isn't removed.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );

    await RightToolbar(page).clickAtom(Atom.Oxygen);
    await dragTo(page, getAtomLocator(page, { atomId: 2 }), {
      x: 520,
      y: 450,
    });
    await dragTo(page, getAtomLocator(page, { atomId: 6 }), {
      x: 670,
      y: 450,
    });
    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('With any Bond tool click the atom with attachment point(s.', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: New bond is created, the attachment point isn't removed.
    */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );

    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await getAtomLocator(page, { atomLabel: 'N' }).first().click({
      force: true,
    });

    await getAtomLocator(page, { atomLabel: 'L#' }).first().click({
      force: true,
    });

    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('Select any Template, press the atom with attachment point and drag.', async () => {
    /*
      Test case: EPMLSOPKET-1645
      Description: The template is sprouted from the selected atom, the attachment point(s) isn't changed or removed.
    */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'Molfiles-V2000/chain-attachment-list.mol',
    );

    await BottomToolbar(page).clickRing(RingButton.Benzene);
    await dragTo(page, getAtomLocator(page, { atomId: 2 }), {
      x: 520,
      y: 450,
    });
    await dragTo(page, getAtomLocator(page, { atomId: 6 }), {
      x: 670,
      y: 450,
    });
    await CommonLeftToolbar(page).areaSelectionTool();
    await CommonLeftToolbar(page).eraseButton.click();

    await takeEditorScreenshot(page);

    for (let i = 0; i < 2; i++) {
      await CommonTopLeftToolbar(page).undo();
    }
    await takeEditorScreenshot(page);
  });

  test('Verify that the attachment point visualization matches the rendering to PNG/SVG mockup(on several structures)', async () => {
    /*
    Test case: EPMLSOPKET-15516, EPMLSOPKET-15517, EPMLSOPKET-15522
    Description: Openeded structures are displayed with the correct attachment points.
    */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/three-examples-attachment-points.mol',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that the attachment point visualization matches the rendering to PNG/SVG mockup(on one structure)', async () => {
    /*
    Test case: EPMLSOPKET-15516, EPMLSOPKET-15518
    Description: Openeded structure are displayed with the correct attachment points.
    */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/four-attachment-point.mol',
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that changing primary attachment points to secondary updates the visualization', async () => {
    /*
    Test case: EPMLSOPKET-15519
    Description: Visualization updates accordingly, displaying 
    the attachment point labels near the curve line.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: true },
    );
    await takeEditorScreenshot(page);
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: false, secondary: true },
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that changing secondary attachment points to primary updates the visualization', async () => {
    /*
    Test case: EPMLSOPKET-15520
    Description: visualization updates accordingly, 
    removing the attachment point labels near the curve line.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { secondary: true },
    );
    await takeEditorScreenshot(page);
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: true, secondary: false },
    );
    await takeEditorScreenshot(page);
  });

  test('Verify that removing all attachment points updates the visualization', async () => {
    /*
    Test case: EPMLSOPKET-15521
    Description:  Visualization no longer displays any 
    attachment point labels near the curve line.
    */
    await openFileAndAddToCanvas(page, 'KET/simple-chain.ket');
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: true, secondary: true },
    );
    await takeEditorScreenshot(page);
    await setAttachmentPoints(
      page,
      getAtomLocator(page, { atomLabel: 'C', atomId: 10 }),
      { primary: false, secondary: false },
    );
    await takeEditorScreenshot(page);
  });
});

test.describe('Attachment Point Tool', () => {
  test('Clean Up and Layout distorted chain with attachment points', async () => {
    /*
    Test case: EPMLSOPKET-1654
    Description: The structures are cleaned correctly without attachment point(s) loss.
    */
    await openFileAndAddToCanvas(
      page,
      'Molfiles-V2000/distorted-chain-with-attachment-points.mol',
    );

    await IndigoFunctionsToolbar(page).layout();
    await takeEditorScreenshot(page);

    await CommonTopLeftToolbar(page).undo();

    await IndigoFunctionsToolbar(page).cleanUp();
    await takeEditorScreenshot(page, { maxDiffPixelRatio: 0.05 });
  });
});
