import path from 'node:path';
import { Page, test, expect } from '@fixtures';
import {
  dragMouseTo,
  takeEditorScreenshot,
  moveMouseToTheMiddleOfTheScreen,
  openFileAndAddToCanvasAsNewProject,
  copyFromCanvasToClipboardByKeyboard,
  cutFromCanvasToClipboardByKeyboard,
  pasteFromClipboardToCanvasByKeyboard,
  clickOnCanvas,
  waitForRender,
  resetZoomLevelToDefault,
  getCachedBodyCenter,
  zoomOutByKeyboard,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import {
  FileType,
  verifyFileExport,
  verifyPNGExport,
  verifySVGExport,
} from '@utils/files/receiveFileComparisonData';
import { Library } from '@tests/pages/macromolecules/Library';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { MonomerOnMicroOption } from '@tests/pages/constants/contextMenu/Constants';
import { verticalFlipByKeyboard } from '@tests/specs/Structure-Creating-&-Editing/Actions-With-Structures/Rotation/utils';
import { MacromoleculesTopToolbar } from '@tests/pages/macromolecules/MacromoleculesTopToolbar';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';
import { EditAbbreviationDialog } from '@tests/pages/molecules/canvas/EditAbbreviation';
import { getBondLocator } from '@utils/macromolecules/polymerBond';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getAbbreviationLocator } from '@utils/canvas/s-group-signes/getAbbreviationLocator';
import { RotationTool } from '@tests/pages/common/canvas/RotationTool';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { pageReload } from '@utils/common/helpers';
import { moveMonomerOnMicro } from '@utils/macromolecules/monomer';

let page: Page;

async function configureInitialState(page: Page) {
  await Library(page).switchToRNATab();
}

test.beforeAll(async ({ initFlexCanvas }) => {
  page = await initFlexCanvas();
});

test.beforeEach(async ({ FlexCanvas: _ }) => {
  await configureInitialState(page);
});

test.afterAll(async ({ closePage }) => {
  await closePage();
});

interface IMonomer {
  monomerDescription: string;
  KETFile: string;
  monomerAlias: string;
  // Set shouldFail to true if you expect test to fail because of existed bug and put issues link to issueNumber
  shouldFail?: boolean;
  // issueNumber is mandatory if shouldFail === true
  issueNumber?: string;
  // set pageReloadNeeded to true if you need to restart ketcher before test (f.ex. to restart font renderer)
  pageReloadNeeded?: boolean;
}

// Unable to stabilize because of Undo/redo shift object on the canvas
// test.describe('Move collapsed monomer on Micro and Undo: ', () => {
//   test.beforeEach(async () => {
//     await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
//   });

//   const movableCollapsedMonomers: IMonomer[] = [
//     {
//       monomerDescription: '1. Petide D (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
//       monomerLocatorText: 'D',
//       pageReloadNeeded: true,
//     },
//     {
//       monomerDescription: '2. Sugar UNA (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/2. Sugar UNA (from library).ket',
//       monomerLocatorText: 'UNA',
//       pageReloadNeeded: true,
//     },
//     {
//       monomerDescription: '3. Base hU (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/3. Base hU (from library).ket',
//       monomerLocatorText: 'hU',
//     },
//     {
//       monomerDescription: '4. Phosphate bnn (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/4. Phosphate bnn (from library).ket',
//       monomerLocatorText: 'bnn',
//       pageReloadNeeded: true,
//     },
//     {
//       monomerDescription: '5. Unsplit nucleotide 5hMedC (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/5. Unsplit nucleotide 5hMedC (from library).ket',
//       monomerLocatorText: '5hMedC',
//     },
//     {
//       monomerDescription: '6. CHEM 4aPEGMal (from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/6. CHEM 4aPEGMal (from library).ket',
//       monomerLocatorText: '4aPEGMal',
//     },
//     {
//       monomerDescription:
//         '7. Peptide X (ambiguouse, alternatives, from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/1. Peptide X (ambiguouse, alternatives, from library).ket',
//       monomerLocatorText: 'X',
//     },
//     {
//       monomerDescription:
//         '8. Peptide A+C+D+E+F+G+H+I+K+L+M+N+O+P+Q+R+S+T+U+V+W+Y (ambiguouse, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/2. Peptide A+C+D+E+F+G+H+I+K+L+M+N+O+P+Q+R+S+T+U+V+W+Y (ambiguouse, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '9. Peptide G+H+I+K+L+M+N+O+P (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/3. Peptide G+H+I+K+L+M+N+O+P (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription:
//         '10. Peptide G,H,I,K,L,M,N,O,P (ambiguous, alternatives)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/4. Peptide G,H,I,K,L,M,N,O,P (ambiguous, alternatives).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '11. Sugar UNA, SGNA, RGNA (ambiguous, alternatives)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/5. Sugar UNA, SGNA, RGNA (ambiguous, alternatives).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '12. Sugar UNA, SGNA, RGNA (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/6. Sugar UNA, SGNA, RGNA (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription:
//         '13. DNA base N (ambiguous, alternatives, from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/7. DNA base N (ambiguous, alternatives, from library).ket',
//       monomerLocatorText: 'N',
//     },
//     {
//       monomerDescription:
//         '14. RNA base N (ambiguous, alternatives, from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/8. RNA base N (ambiguous, alternatives, from library).ket',
//       monomerLocatorText: 'N',
//     },
//     {
//       monomerDescription: '15. Base M (ambiguous, alternatives, from library)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/9. Base M (ambiguous, alternatives, from library).ket',
//       monomerLocatorText: 'M',
//     },
//     {
//       monomerDescription: '16. DNA base A+C+G+T (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/10. DNA base A+C+G+T (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '17. RNA base A+C+G+U (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/11. RNA base A+C+G+U (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '18. Base A+C (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/12. Base A+C (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//       pageReloadNeeded: true,
//     },
//     {
//       monomerDescription: '19. Phosphate bnn,cmp,nen (ambiguous, alternatives)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/13. Phosphate bnn,cmp,nen (ambiguous, alternatives).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '20. Phosphate bnn+cmp+nen (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/14. Phosphate bnn+cmp+nen (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//       pageReloadNeeded: true,
//     },
//     {
//       monomerDescription:
//         '21. CHEM PEG-2,PEG-4,PEG-6 (ambiguous, alternatives)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/15. CHEM PEG-2,PEG-4,PEG-6 (ambiguous, alternatives).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '22. CHEM PEG-2+PEG-4+PEG-6 (ambiguous, mixed)',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/16. CHEM PEG-2+PEG-4+PEG-6 (ambiguous, mixed).ket',
//       monomerLocatorText: '%',
//     },
//     {
//       monomerDescription: '23. Unknown nucleotide',
//       KETFile:
//         'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/17. Unknown nucleotide.ket',
//       monomerLocatorText: 'Unknown',
//     },
//   ];

//   for (const movableCollapsedMonomer of movableCollapsedMonomers) {
//     test(`${movableCollapsedMonomer.monomerDescription}`, async () => {
//       /*
//        * Test task: https://github.com/epam/ketcher/issues/5773
//        * Description: Verify that moving a collapsed monomer (abbreviation) to a new location
//        *              on the canvas and then using Undo correctly repositions the monomer back to
//        *              its original position, then Redo moves it back to the new location
//        *
//        * Case: 1. Load monomer on Molecules canvas and move it to certain place
//        *       2. Take screenshot to witness initial position
//        *       3. Grab it and move it to the top left corner
//        *       6. Take screenshot to witness final position
//        *       7. Press Undo button to witness initial position
//        */
//       if (movableCollapsedMonomer.pageReloadNeeded) {
//         await pageReload(page);
//         await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
//       }

//       await openFileAndAddToCanvasAsNewProject(page,
//         movableCollapsedMonomer.KETFile,
//       );
//       const canvasLocator = page.getByTestId(KETCHER_CANVAS);
//       const monomerLocator = canvasLocator.getByText(
//         movableCollapsedMonomer.monomerLocatorText,
//         { exact: true },
//       );
//       await moveMonomerOnMicro(page, monomerLocator, 400, 400);
//       await moveMouseToTheMiddleOfTheScreen(page);
//       await takeEditorScreenshot(page);

//       await moveMonomerOnMicro(page, monomerLocator, 100, 100);
//       await moveMouseToTheMiddleOfTheScreen(page);
//       await takeEditorScreenshot(page);

//       await CommonTopLeftToolbar(page).undo();
//       await takeEditorScreenshot(page);

//       // Test should be skipped if related bug exists
//       test.fixme(
//         movableCollapsedMonomer.shouldFail === true,
//         `That test results are wrong because of ${movableCollapsedMonomer.issueNumber} issue(s).`,
//       );
//     });
//   }
// });

const movableCollapsedMonomers: IMonomer[] = [
  {
    monomerDescription: '1. Petide D (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
    monomerAlias: 'D',
    pageReloadNeeded: true,
  },
  {
    monomerDescription: '2. Sugar UNA (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/2. Sugar UNA (from library).ket',
    monomerAlias: 'UNA',
    pageReloadNeeded: true,
  },
  {
    monomerDescription: '3. Base hU (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/3. Base hU (from library).ket',
    monomerAlias: 'hU',
  },
  {
    monomerDescription: '4. Phosphate bnn (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/4. Phosphate bnn (from library).ket',
    monomerAlias: 'bnn',
    pageReloadNeeded: true,
  },
  {
    monomerDescription: '5. Unsplit nucleotide 5hMedC (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/5. Unsplit nucleotide 5hMedC (from library).ket',
    monomerAlias: '5hMedC',
  },
  {
    monomerDescription: '6. CHEM 4aPEGMal (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/6. CHEM 4aPEGMal (from library).ket',
    monomerAlias: '4aPEGMal',
  },
  {
    monomerDescription: '7. Peptide X (ambiguouse, alternatives, from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/1. Peptide X (ambiguouse, alternatives, from library).ket',
    monomerAlias: 'X',
  },
  {
    monomerDescription:
      '8. Peptide A+C+D+E+F+G+H+I+K+L+M+N+O+P+Q+R+S+T+U+V+W+Y (ambiguouse, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/2. Peptide A+C+D+E+F+G+H+I+K+L+M+N+O+P+Q+R+S+T+U+V+W+Y (ambiguouse, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '9. Peptide G+H+I+K+L+M+N+O+P (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/3. Peptide G+H+I+K+L+M+N+O+P (ambiguous, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription:
      '10. Peptide G,H,I,K,L,M,N,O,P (ambiguous, alternatives)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/4. Peptide G,H,I,K,L,M,N,O,P (ambiguous, alternatives).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '11. Sugar UNA, SGNA, RGNA (ambiguous, alternatives)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/5. Sugar UNA, SGNA, RGNA (ambiguous, alternatives).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '12. Sugar UNA, SGNA, RGNA (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/6. Sugar UNA, SGNA, RGNA (ambiguous, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription:
      '13. DNA base N (ambiguous, alternatives, from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/7. DNA base N (ambiguous, alternatives, from library).ket',
    monomerAlias: 'N',
  },
  {
    monomerDescription:
      '14. RNA base N (ambiguous, alternatives, from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/8. RNA base N (ambiguous, alternatives, from library).ket',
    monomerAlias: 'N',
  },
  {
    monomerDescription: '15. Base M (ambiguous, alternatives, from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/9. Base M (ambiguous, alternatives, from library).ket',
    monomerAlias: 'M',
  },
  {
    monomerDescription: '16. DNA base A+C+G+T (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/10. DNA base A+C+G+T (ambiguous, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '17. RNA base A+C+G+U (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/11. RNA base A+C+G+U (ambiguous, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '18. Base A+C (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/12. Base A+C (ambiguous, mixed).ket',
    monomerAlias: '%',
    pageReloadNeeded: true,
  },
  {
    monomerDescription: '19. Phosphate bnn,cmp,nen (ambiguous, alternatives)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/13. Phosphate bnn,cmp,nen (ambiguous, alternatives).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '20. Phosphate bnn+cmp+nen (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/14. Phosphate bnn+cmp+nen (ambiguous, mixed).ket',
    monomerAlias: '%',
    pageReloadNeeded: true,
  },
  {
    monomerDescription: '21. CHEM PEG-2,PEG-4,PEG-6 (ambiguous, alternatives)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/15. CHEM PEG-2,PEG-4,PEG-6 (ambiguous, alternatives).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '22. CHEM PEG-2+PEG-4+PEG-6 (ambiguous, mixed)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/16. CHEM PEG-2+PEG-4+PEG-6 (ambiguous, mixed).ket',
    monomerAlias: '%',
  },
  {
    monomerDescription: '23. Unknown nucleotide',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Negative/17. Unknown nucleotide.ket',
    monomerAlias: 'Unknown',
  },
];

test.describe('Move collapsed monomer on Micro and Undo: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const movableCollapsedMonomer of movableCollapsedMonomers) {
    test(`${movableCollapsedMonomer.monomerDescription}`, async () => {
      if (movableCollapsedMonomer.pageReloadNeeded) {
        await pageReload(page);
        await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
      }

      await openFileAndAddToCanvasAsNewProject(
        page,
        movableCollapsedMonomer.KETFile,
      );

      const monomerLocator = getAbbreviationLocator(page, {
        name: movableCollapsedMonomer.monomerAlias,
      });
      await expect(monomerLocator).toBeVisible();

      await moveMonomerOnMicro(page, monomerLocator, 400, 400);
      const firstMoveBox = await monomerLocator.boundingBox();
      if (!firstMoveBox) {
        throw new Error('The monomer was not visible after the first move.');
      }

      await moveMonomerOnMicro(page, monomerLocator, 100, 100);
      await expect
        .poll(async () => {
          const box = await monomerLocator.boundingBox();
          return box
            ? Math.hypot(box.x - firstMoveBox.x, box.y - firstMoveBox.y)
            : 0;
        })
        .toBeGreaterThan(2);
      const secondMoveBox = await monomerLocator.boundingBox();
      if (!secondMoveBox) {
        throw new Error('The monomer was not visible after the second move.');
      }
      await CommonTopLeftToolbar(page).undo();

      await expect
        .poll(async () => {
          const box = await monomerLocator.boundingBox();
          if (!box) return Infinity;

          const distanceToFirstMove = Math.hypot(
            box.x - firstMoveBox.x,
            box.y - firstMoveBox.y,
          );
          const distanceToSecondMove = Math.hypot(
            box.x - secondMoveBox.x,
            box.y - secondMoveBox.y,
          );
          return distanceToFirstMove - distanceToSecondMove;
        })
        .toBeLessThan(0);
    });
  }
});

async function moveExpandedMonomerOnMicro(page: Page, x: number, y: number) {
  const bondLocator = getBondLocator(page, { bondId: 7 });
  await bondLocator.hover({ force: true });
  await dragMouseTo(page, x, y);
}

const movableExpandedMonomers: IMonomer[] = [
  {
    monomerDescription: '1. Petide D (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
    monomerAlias: 'D',
  },
  {
    monomerDescription: '2. Sugar UNA (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/2. Sugar UNA (from library).ket',
    monomerAlias: 'UNA',
  },
  {
    monomerDescription: '3. Base hU (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/3. Base hU (from library).ket',
    monomerAlias: 'hU',
  },
  {
    monomerDescription: '4. Phosphate bnn (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/4. Phosphate bnn (from library).ket',
    monomerAlias: 'bnn',
  },
  {
    monomerDescription: '5. Unsplit nucleotide 5hMedC (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/5. Unsplit nucleotide 5hMedC (from library).ket',
    monomerAlias: '5hMedC',
  },
  {
    monomerDescription: '6. CHEM 4aPEGMal (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/6. CHEM 4aPEGMal (from library).ket',
    monomerAlias: '4aPEGMal',
  },
];

test.describe('Move in expanded state on Micro canvas: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const movableExpandedMonomer of movableExpandedMonomers) {
    test(`${movableExpandedMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/5773
       * Description: Verify that expanded macromolecules can be moved across the canvas
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       2. Take screenshot to witness initial position
       *       3. Grab it and move it to the top left corner
       *       6. Take screenshot to witness final position
       */
      await openFileAndAddToCanvasAsNewProject(
        page,
        movableExpandedMonomer.KETFile,
      );

      await ContextMenu(
        page,
        getAbbreviationLocator(page, {
          name: movableExpandedMonomer.monomerAlias,
        }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await takeEditorScreenshot(page);

      await moveExpandedMonomerOnMicro(page, 300, 200);
      await moveMouseToTheMiddleOfTheScreen(page);

      await takeEditorScreenshot(page, {
        hideMacromoleculeEditorScrollBars: true,
      });

      // Test should be skipped if related bug exists
      test.fixme(
        movableExpandedMonomer.shouldFail === true,
        `That test results are wrong because of ${movableExpandedMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Move expanded monomer on Micro and Undo: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const movableExpandedMonomer of movableExpandedMonomers) {
    test(`${movableExpandedMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/5773
       * Description: Verify that expanded macromolecules can be moved across the canvas
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       2. Take screenshot to witness initial position
       *       3. Grab it and move it to the top left corner
       *       6. Take screenshot to witness final position
       *       7. Press Undo button
       *       8. Take screenshot to witness initial position
       */
      await openFileAndAddToCanvasAsNewProject(
        page,
        movableExpandedMonomer.KETFile,
      );

      await ContextMenu(
        page,
        getAbbreviationLocator(page, {
          name: movableExpandedMonomer.monomerAlias,
        }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await takeEditorScreenshot(page);

      await moveExpandedMonomerOnMicro(page, 250, 400);
      await moveMouseToTheMiddleOfTheScreen(page);
      await takeEditorScreenshot(page);

      await CommonTopLeftToolbar(page).undo();
      await takeEditorScreenshot(page, {
        hideMacromoleculeEditorScrollBars: true,
      });

      // Test should be skipped if related bug exists
      test.fixme(
        movableExpandedMonomer.shouldFail === true,
        `That test results are wrong because of ${movableExpandedMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

const expandableMonomer: IMonomer = {
  monomerDescription: '1. Petide D (from library)',
  KETFile:
    'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
  monomerAlias: 'D',
};

test(`Verify that the system supports undo/redo functionality for expanding and collapsing monomers in micro mode`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that the system supports undo/redo functionality for expanding and collapsing monomers in micro mode
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Expand it
   *       2. Take screenshot to witness initial state
   *       3. Press Undo button
   *       4. Take screenshot to witness final position
   *       5. Press Redo button
   */
  await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, {
      name: expandableMonomer.monomerAlias,
    }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page);
  await CommonTopLeftToolbar(page).undo();
  await takeEditorScreenshot(page);
  await CommonTopLeftToolbar(page).redo();
  await takeEditorScreenshot(page);
});

test(`Verify switching back from micro mode to macro mode with expanded and collapsed monomers`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify switching back from micro mode to macro mode with expanded and collapsed monomers
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Expand it
   *       2. Take screenshot to witness initial state
   *       3. Switch to Macro mode
   *       4. Switch to Micro mode
   *       6. Take screenshot to witness final position
   */
  await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page);
  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
  await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  await takeEditorScreenshot(page);

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5849 issue(s).`,
  );
});

const copyableMonomer: IMonomer = {
  monomerDescription: '1. Petide D (from library)',
  KETFile:
    'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
  monomerAlias: 'D',
};

test(`Verify that the system supports copy/paste functionality for collapsed monomers in micro mode`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that the system supports copy/paste functionality for collapsed monomers in micro mode
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Copy monomer to clipboard
   *       4. Paste it to the canvas
   *       5. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(page, copyableMonomer.KETFile);
  await takeEditorScreenshot(page);
  await getAbbreviationLocator(page, {
    name: copyableMonomer.monomerAlias,
  }).click({ force: true });
  await copyFromCanvasToClipboardByKeyboard(page);
  await pasteFromClipboardToCanvasByKeyboard(page);
  await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
  await takeEditorScreenshot(page);
});

const cutableMonomer: IMonomer = {
  monomerDescription: '1. Petide D (from library)',
  KETFile:
    'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
  monomerAlias: 'D',
};

test(`Verify that the system supports cut/paste functionality for collapsed monomers in micro mode`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that the system supports cut/paste functionality for collapsed monomers in micro mode
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Cut monomer to clipboard
   *       4. Paste it to the canvas
   *       5. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(page, cutableMonomer.KETFile);
  await takeEditorScreenshot(page);
  await getAbbreviationLocator(page, {
    name: cutableMonomer.monomerAlias,
  }).click({ force: true });

  await cutFromCanvasToClipboardByKeyboard(page);
  await pasteFromClipboardToCanvasByKeyboard(page);
  await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
  await takeEditorScreenshot(page);
});

test(`Verify that the system supports copy/paste functionality for expanded monomers in micro mode`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that the system supports copy/paste functionality for expanded monomers in micro mode
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Expand monomer
   *       3. Click on any monomer bond to select it
   *       4. Take screenshot to witness initial state
   *       5. Copy monomer to clipboard
   *       6. Paste it to the canvas
   *       7. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(page, copyableMonomer.KETFile);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, {
      name: copyableMonomer.monomerAlias,
    }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page);
  await getBondLocator(page, { bondId: 1 }).click({ force: true });
  await copyFromCanvasToClipboardByKeyboard(page);
  await pasteFromClipboardToCanvasByKeyboard(page);
  await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });

  await takeEditorScreenshot(page);

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5831 issue(s).`,
  );
});

test(`Verify that the system supports cut/paste functionality for expanded monomers in micro mode`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that the system supports cut/paste functionality for expanded monomers in micro mode
   *
   * Case: 1. Load monomer on Molecules canvas
   *       2. Expand monomer
   *       3. Click on any monomer bond to select it
   *       4. Take screenshot to witness initial state
   *       5. Cut monomer to clipboard
   *       6. Paste it to the canvas
   *       7. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(page, cutableMonomer.KETFile);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: cutableMonomer.monomerAlias }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page);
  await getBondLocator(page, { bondId: 1 }).click({ force: true });
  await cutFromCanvasToClipboardByKeyboard(page);
  await pasteFromClipboardToCanvasByKeyboard(page);
  await clickOnCanvas(page, 200, 200, { from: 'pageTopLeft' });
  await takeEditorScreenshot(page);

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5831 issue(s).`,
  );
});

test(`Verify that "Expand monomer" does not break cyclic structures when the ring is expanded`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that "Expand monomer" does not break cyclic structures when the ring is expanded
   *
   * Case: 1. Load monomer cycle on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Expand all monomers from cycle
   *       4. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Micro-Macro-Switcher/All type of monomers cycled.ket',
  );
  await CommonTopRightToolbar(page).setZoomInputValue('50');
  await takeEditorScreenshot(page);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'A' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '5hMedC' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'gly' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'Mal' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '12ddR' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: 'oC64m5' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page);

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5670 issue(s).`,
  );
});

test(`Verify that expanding multiple monomers works in a left-to-right order within a chain`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that expanding multiple monomers works in a left-to-right order within a chain
   *
   * Case: 1. Load monomer chain on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Expand all monomers from  chain (from right to left)
   *       4. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Micro-Macro-Switcher/All type of monomers in horisontal chain.ket',
  );
  await CommonTopRightToolbar(page).setZoomInputValue('50');
  await takeEditorScreenshot(page);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '12ddR' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'Mal' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'A' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '5hMedC' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'gly' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: 'oC64m5' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page, { hideMacromoleculeEditorScrollBars: true });

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5670 issue(s).`,
  );
});

test(`Verify that expanding multiple monomers works in a top-to-bottom order within a chain`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that expanding multiple monomers works in a top-to-bottom order within a chain
   *
   * Case: 1. Load monomer chain on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Expand all monomers from chain (from top to bottom)
   *       4. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Micro-Macro-Switcher/All type of monomers in vertical chain.ket',
  );
  await CommonTopRightToolbar(page).setZoomInputValue('40');
  await takeEditorScreenshot(page);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: 'oC64m5' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'gly' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '5hMedC' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'A' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'Mal' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '12ddR' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page, { hideMacromoleculeEditorScrollBars: true });

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5670 issue(s).`,
  );
});

test(`Verify that expanding monomers with big mircomolecule ring structures in the middle behaves correctly without breaking the chain`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that expanding monomers with big mircomolecule ring structures in the middle behaves correctly without breaking the chain
   *
   * Case: 1. Load monomer chain on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. Expand all monomers from chain (from right to left)
   *       4. Take screenshot to witness final position
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Micro-Macro-Switcher/All type of monomers in horisontal chain and large micromolecule in the middle.ket',
  );
  await takeEditorScreenshot(page);
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: 'oC64m5' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'gly' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '5hMedC' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'A' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(page, getAbbreviationLocator(page, { name: 'Mal' })).click(
    MonomerOnMicroOption.ExpandMonomer,
  );
  await ContextMenu(
    page,
    getAbbreviationLocator(page, { name: '12ddR' }),
  ).click(MonomerOnMicroOption.ExpandMonomer);
  await takeEditorScreenshot(page, { hideMacromoleculeEditorScrollBars: true });

  test.fixme(
    true,
    `That test results are wrong because of https://github.com/epam/ketcher/issues/5670 issue(s).`,
  );
});

type monomer = {
  name: string;
  AtomId: number;
};

const monomers: monomer[] = [
  { name: '12ddR', AtomId: 70 },
  { name: 'Mal', AtomId: 0 },
  { name: 'A', AtomId: 58 },
  { name: '5hMedC', AtomId: 53 },
  { name: 'gly', AtomId: 30 },
  { name: 'oC64m5', AtomId: 25 },
];

test(`Verify that deleting an expanded monomer in a chain structure using the Erase tool cause Edit Abbreviations dialog to appear`, async ({
  MoleculesCanvas: _,
}) => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/5773
   * Description: Verify that deleting an expanded monomer in a chain structure using the Erase tool cause Edit Abbreviations dialog to appear
   *
   * Case: 1. Load monomer chain on Molecules canvas
   *       2. Take screenshot to witness initial state
   *       3. For each monomer do the following:
   *           3.1 Expand monomer
   *           3.2 Select Erase tool and click on expanded monomer
   *           3.3 Take screenshot to witness opened dialog
   *           3.4 Press Cancel in appeared Abbriviation dialog
   *           3.5 Undo changes to collapse momomer back
   */

  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Micro-Macro-Switcher/All type of monomers in horisontal chain.ket',
  );
  await takeEditorScreenshot(page);

  for (const monomer of monomers) {
    await ContextMenu(
      page,
      getAbbreviationLocator(page, { name: monomer.name }),
    ).click(MonomerOnMicroOption.ExpandMonomer);
    await CommonLeftToolbar(page).erase({ timeout: 0 });
    await getAtomLocator(page, { atomId: monomer.AtomId }).click({
      force: true,
    });
    await expect(EditAbbreviationDialog(page).window).toBeVisible();
    await EditAbbreviationDialog(page).cancel();
    await CommonTopLeftToolbar(page).undo();
  }
});

// NOT ACTUAL BECAUSE OF BUG: https://github.com/epam/ketcher/issues/5849
// async function clickOnBondOfExpandedMonomer(page: Page, bondId: number) {
//   await clickOnBondById(page, bondId);
// }
// const tryToChangeMonomers: IMonomer[] = [
//   {
//     monomerDescription: '1. Petide D (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
//     monomerLocatorText: 'D',
//   },
//   {
//     monomerDescription: '2. Sugar UNA (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/2. Sugar UNA (from library).ket',
//     monomerLocatorText: 'UNA',
//   },
//   {
//     monomerDescription: '3. Base hU (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/3. Base hU (from library).ket',
//     monomerLocatorText: 'hU',
//   },
//   {
//     monomerDescription: '4. Phosphate bnn (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/4. Phosphate bnn (from library).ket',
//     monomerLocatorText: 'bnn',
//   },
//   {
//     monomerDescription: '5. Unsplit nucleotide 5hMedC (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/5. Unsplit nucleotide 5hMedC (from library).ket',
//     monomerLocatorText: '5hMedC',
//   },
//   {
//     monomerDescription: '6. CHEM 4aPEGMal (from library)',
//     KETFile:
//       'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/6. CHEM 4aPEGMal (from library).ket',
//     monomerLocatorText: '4aPEGMal',
//   },
// ];

// test.describe('Trying to change: ', () => {
//   test.beforeEach(async () => {
//     await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
//   });

//   for (const tryToChangeMonomer of tryToChangeMonomers) {
//     test(`${tryToChangeMonomer.monomerDescription}`, async () => {
//       /*
//        * Test task: https://github.com/epam/ketcher/issues/5773
//        * Description: Verify that no atoms or bonds can be added/removed from the expanded monomer
//        *
//        * Case: 1. Load monomer Molecules canvas
//        *       2. Expand it
//        *       2. Take screenshot to witness initial state
//        *       3. For each monomer do the following:
//        *           3.1 Select atom from right tool bar (Br) and click on any atom of expanded monomer
//        *           3.2 Take screenshot to witness opened dialog
//        *           3.3 Press Cancel on appeared dialog
//        *           3.4 Select triple bond from left menu and click on any bond of expanded monomer
//        *           3.5 Take screenshot to witness opened dialog
//        *           3.6 Press Cancel on appeared dialog
//        */

//       await openFileAndAddToCanvasAsNewProject(page,
//         tryToChangeMonomer.KETFile,

//       );
//       await expandMonomer(page, tryToChangeMonomer.monomerLocatorText);
//       await takeEditorScreenshot(page);
//       const atomToolbar = RightToolbar(page);

//       await atomToolbar.clickAtom(Atom.Bromine);
//       await getAtomLocator(page, { atomId: 1 }).click({ force: true });
//       await takeEditorScreenshot(page);
//       await pressCancelAtEditAbbreviationDialog(page);

//       await CommonLeftToolbar(page).selectBondTool(MicroBondType.Triple);
//       await clickOnBondOfExpandedMonomer(page, 1);
//       await takeEditorScreenshot(page);
//       await pressCancelAtEditAbbreviationDialog(page);

//       // Test should be skipped if related bug exists
//       test.fixme(
//         expandableMonomer.shouldFail === true,
//         `That test results are wrong because of ${tryToChangeMonomer.issueNumber} issue(s).`,
//       );
//     });
//   }
// });

test(
  `Verify that after using the Erase tool to delete an expanded monomer in both chain and ring structures, ` +
    `the Undo and Redo functionality works correctly, restoring or re-removing the expanded monomer and its bonds`,
  async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/5773
     * Description: Verify that after using the Erase tool to delete an expanded monomer in both chain and ring structures,
     *              the Undo and Redo functionality works correctly, restoring or re-removing the expanded monomer and its bonds
     *
     * Case: 1. Load monomer chain on Molecules canvas
     *       2. Take screenshot to witness initial state
     *         3. For each monomer do the following:
     *           3.1 Expand monomer
     *           3.2 Click on any atom to select molecule inside monomer
     *           3.3 Press Erase tool button to delete expanded monomer
     *           3.4 Take screenshot to witness monomer erase
     *           3.5 Press Undo button
     *           3.6 Take screenshot to witness monomer got back
     *           3.7 Press Undo button
     *           3.8 Take screenshot to witness monomer got collapsed
     */
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();

    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Micro-Macro-Switcher/All type of monomers in horisontal chain.ket',
    );
    // Pic 1
    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
    });

    for (const monomer of monomers) {
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomer.name }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await getAtomLocator(page, { atomId: monomer.AtomId }).click({
        force: true,
      });
      await CommonLeftToolbar(page).erase();
      // Pic 2, 5, 8, 11, 14, 17
      await takeEditorScreenshot(page, {
        hideMacromoleculeEditorScrollBars: true,
      });
      await CommonTopLeftToolbar(page).undo();
      // Pic 3, 6, 9, 12, 15, 18
      await takeEditorScreenshot(page, {
        hideMacromoleculeEditorScrollBars: true,
      });
      await CommonTopLeftToolbar(page).undo();
      // Pic 4, 6, 10, 13, 16, 19
      await takeEditorScreenshot(page, {
        hideMacromoleculeEditorScrollBars: true,
      });
    }
  },
);

const expandableMonomers: IMonomer[] = [
  {
    monomerDescription: '1. Petide D (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/1. Petide D (from library).ket',
    monomerAlias: 'D',
  },
  {
    monomerDescription: '2. Sugar UNA (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/2. Sugar UNA (from library).ket',
    monomerAlias: 'UNA',
  },
  {
    monomerDescription: '3. Base hU (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/3. Base hU (from library).ket',
    monomerAlias: 'hU',
  },
  {
    monomerDescription: '4. Phosphate bnn (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/4. Phosphate bnn (from library).ket',
    monomerAlias: 'bnn',
  },
  {
    monomerDescription: '5. Unsplit nucleotide 5hMedC (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/5. Unsplit nucleotide 5hMedC (from library).ket',
    monomerAlias: '5hMedC',
  },
  {
    monomerDescription: '6. CHEM 4aPEGMal (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Basic-Monomers/Positive/6. CHEM 4aPEGMal (from library).ket',
    monomerAlias: '4aPEGMal',
  },
];

test.describe('Check that in preview expanded monomers exported both to PNG in their atom and bond form: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that in preview expanded monomers exported both to PNG in their atom and bond form
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Open Save dialog and select PNG Image option
       *       4. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);

      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await verifyPNGExport(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that in preview expanded monomers exported both to SVG in their atom and bond form: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that in preview expanded monomers exported both to SVG in their atom and bond form
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Open Save dialog and select SVG Document option
       *       4. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await verifySVGExport(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that any flipping of the expanded monomers reflected in the exported PNG images: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that any flipping of the expanded monomers reflected in the exported PNG images
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Select it all
       *       4. Flip it
       *       5. Open Save dialog and select PNG Image option
       *       6. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await verticalFlipByKeyboard(page);
      await verifyPNGExport(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that any flipping of the expanded monomers reflected in the exported SVG images: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that any flipping of the expanded monomers reflected in the exported SVG images
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Select it all
       *       4. Flip it
       *       5. Open Save dialog and select SVG Document option
       *       6. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await verticalFlipByKeyboard(page);
      await verifySVGExport(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that any rotating of the expanded monomers reflected in the exported PNG images: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that any flipping of the expanded monomers reflected in the exported PNG images
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Select it all
       *       4. Flip it
       *       5. Open Save dialog and select PNG Image option
       *       6. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await zoomOutByKeyboard(page);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await RotationTool(page).moveRotationHandleTo({ x: 750, y: 150 });
      await verifyPNGExport(page);
      await resetZoomLevelToDefault(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that any rotating of the expanded monomers reflected in the exported SVG images: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that any flipping of the expanded monomers reflected in the exported SVG images
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Expand it
       *       3. Select it all
       *       4. Flip it
       *       5. Open Save dialog and select SVG Document option
       *       6. Take screenshot to witness export preview
       */
      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await zoomOutByKeyboard(page);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: expandableMonomer.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await RotationTool(page).moveRotationHandleTo({ x: 750, y: 150 });
      await verifySVGExport(page);
      await resetZoomLevelToDefault(page);
      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that non-expanded monomers exported as their symbols in PNG: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that non-expanded monomers exported as their symbols in PNG
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Open Save dialog and select PNG Image option
       *       3. Take screenshot to witness export preview
       */

      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await verifyPNGExport(page);

      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that non-expanded monomers exported as their symbols in SVG: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const expandableMonomer of expandableMonomers) {
    test(`${expandableMonomer.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that non-expanded monomers exported as their symbols in SVG
       *
       * Case: 1. Load monomer on Molecules canvas
       *       2. Open Save dialog and select SVG Document option
       *       3. Take screenshot to witness export preview
       */

      await openFileAndAddToCanvasAsNewProject(page, expandableMonomer.KETFile);
      await verifySVGExport(page);

      // Test should be skipped if related bug exists
      test.fixme(
        expandableMonomer.shouldFail === true,
        `That test results are wrong because of ${expandableMonomer.issueNumber} issue(s).`,
      );
    });
  }
});

const monomerCompositions: IMonomer[] = [
  {
    monomerDescription: '1. Petide L (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/1. Petide L (from library) surrounded by all types of monomers.ket',
    monomerAlias: 'L',
  },
  {
    monomerDescription: '2. Sugar UNA (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/2. Sugar UNA (from library) surrounded by all types of monomers.ket',
    monomerAlias: 'UNA',
  },
  {
    monomerDescription: '3. Base nC6n5C (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/3. Base nC6n5C (from library) surrounded by all types of monomers.ket',
    monomerAlias: 'nC6n5C',
  },
  {
    monomerDescription: '4. Phosphate bnn (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/4. Phosphate bnn (from library) surrounded by all types of monomers.ket',
    monomerAlias: 'bnn',
  },
  {
    monomerDescription: '5. Unsplit nucleotide Super-G (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/5. Unsplit nucleotide Super-G (from library) surrounded by all types of monomers.ket',
    monomerAlias: 'Super-G',
  },
  {
    monomerDescription: '6. CHEM 4FB (from library)',
    KETFile:
      'KET/Micro-Macro-Switcher/Expand-monomers/6. CHEM 4FB (from library) surrounded by all types of monomers.ket',
    monomerAlias: '4FB',
  },
];

test.describe('Check that part expanded and part non-expanded monomers on same structure exported as their symbols and their atom and bond form in PNG: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const monomerComposition of monomerCompositions) {
    test(`${monomerComposition.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that part expanded and part non-expanded monomers on same structure exported as their symbols and their atom and bond form in PNG
       *
       * Case: 1. Load monomer composition on Molecules canvas
       *       2. Expand monomer at the center
       *       2. Open Save dialog and select PNG Image option
       *       3. Take screenshot to witness export preview
       */

      await openFileAndAddToCanvasAsNewProject(
        page,
        monomerComposition.KETFile,
      );
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await verifyPNGExport(page);

      // Test should be skipped if related bug exists
      test.fixme(
        monomerComposition.shouldFail === true,
        `That test results are wrong because of ${monomerComposition.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that part expanded and part non-expanded monomers on same structure exported as their symbols and their atom and bond form in SVG: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const monomerComposition of monomerCompositions) {
    test(`${monomerComposition.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7036
       * Description: Check that part expanded and part non-expanded monomers on same structure exported as their symbols and their atom and bond form in SVG
       *
       * Case: 1. Load monomer composition on Molecules canvas
       *       2. Expand monomer at the center
       *       3. Open Save dialog and select SVG Document option
       *       4. Take screenshot to witness export preview
       */

      await openFileAndAddToCanvasAsNewProject(
        page,
        monomerComposition.KETFile,
      );

      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);

      await verifySVGExport(page);

      // Test should be skipped if related bug exists
      test.fixme(
        monomerComposition.shouldFail === true,
        `That test results are wrong because of ${monomerComposition.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('If a monomer is expanded in small molecules mode, that option should be stored by Ketcher: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const monomerComposition of monomerCompositions) {
    test(`${monomerComposition.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7086
       * Description: If a monomer is expanded in small molecules mode, that option should be stored by Ketcher (and passed on to Indigo when appropriate - export/layout...)
       *
       * Case: 1. Load monomer composition on Molecules canvas
       *       2. Expand monomer at the center
       *       3. Validate export to Ket
       *       4. Load export result to clean canvas
       *       4. Take screenshot to witness result
       */
      const parsed = path.parse(monomerComposition.KETFile);
      const exportResultFileName = path.join(
        parsed.dir,
        `${parsed.name}-expected${parsed.ext}`,
      );

      await openFileAndAddToCanvasAsNewProject(
        page,
        monomerComposition.KETFile,
      );

      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await verifyFileExport(page, exportResultFileName, FileType.KET);

      await openFileAndAddToCanvasAsNewProject(page, exportResultFileName);
      await takeEditorScreenshot(page);

      // Test should be skipped if related bug exists
      test.fixme(
        monomerComposition.shouldFail === true,
        `That test results are wrong because of ${monomerComposition.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that if a monomer is manipulated (rotated, flipped) in small molecules mode, the manipulations stored by Ketcher even if the monomer is later collapsed: ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const monomerComposition of monomerCompositions) {
    test(`${monomerComposition.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7086
       * Description: Check that if a monomer is manipulated (rotated, flipped) in small molecules mode, the manipulations stored by Ketcher even if the monomer is later collapsed
       *
       * Case: 1. Load monomer composition on Molecules canvas
       *       2. Expand monomer
       *       3. Flip it
       *       4. Rotate it
       *       5. Collapse monomer
       *       6. Validate export to Ket
       *       7. Load export result to clean canvas
       *       8. Take screenshot to witness result
       */
      const parsed = path.parse(monomerComposition.KETFile);
      const exportResultFileName = path.join(
        parsed.dir,
        `${parsed.name}-expected2${parsed.ext}`,
      );

      await openFileAndAddToCanvasAsNewProject(
        page,
        monomerComposition.KETFile,
      );

      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await verticalFlipByKeyboard(page);
      await RotationTool(page).moveRotationHandleTo({ x: 950, y: 150 });
      await selectAllStructuresOnCanvas(page);
      const middleOfTheScreen = await getCachedBodyCenter(page);
      await waitForRender(page, async () => {
        await ContextMenu(page, middleOfTheScreen).click(
          MonomerOnMicroOption.CollapseMonomers,
        );
      });

      await verifyFileExport(page, exportResultFileName, FileType.KET);

      await openFileAndAddToCanvasAsNewProject(page, exportResultFileName);
      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await takeEditorScreenshot(page);

      // Test should be skipped if related bug exists
      test.fixme(
        monomerComposition.shouldFail === true,
        `That test results are wrong because of ${monomerComposition.issueNumber} issue(s).`,
      );
    });
  }
});

test.describe('Check that when going back to macromolecules mode, the monomer is still be represented with a symbol (sequence) or with a shape (flex/snake): ', () => {
  test.beforeEach(async () => {
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  for (const monomerComposition of monomerCompositions) {
    test(`${monomerComposition.monomerDescription}`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7086
       * Description: Check that when going back to macromolecules mode, the monomer is still be represented with a symbol (sequence) or with a shape (flex/snake).
       *
       * Case: 1. Load monomer composition on Molecules canvas
       *       2. Expand monomer
       *       3. Flip it
       *       4. Rotate it
       *       5. Switch to Macromolecules mode - Flex mode
       *       6. Take screenshot to witness result
       *       7. Switch to Sequence mode
       *       8. Take screenshot to witness result
       */
      await openFileAndAddToCanvasAsNewProject(
        page,
        monomerComposition.KETFile,
      );
      await resetZoomLevelToDefault(page);
      await zoomOutByKeyboard(page);

      await ContextMenu(
        page,
        getAbbreviationLocator(page, { name: monomerComposition.monomerAlias }),
      ).click(MonomerOnMicroOption.ExpandMonomer);
      await clickOnCanvas(page, 0, 0, { from: 'pageTopLeft' });
      await selectAllStructuresOnCanvas(page);
      await verticalFlipByKeyboard(page);
      await RotationTool(page).moveRotationHandleTo({ x: 950, y: 150 });
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
        LayoutMode.Flex,
      );
      await takeEditorScreenshot(page, {
        hideMonomerPreview: true,
        hideMacromoleculeEditorScrollBars: true,
      });
      await MacromoleculesTopToolbar(page).selectLayoutModeTool(
        LayoutMode.Sequence,
      );
      await takeEditorScreenshot(page, {
        hideMonomerPreview: true,
        hideMacromoleculeEditorScrollBars: true,
      });

      // Test should be skipped if related bug exists
      test.fixme(
        monomerComposition.shouldFail === true,
        `That test results are wrong because of ${monomerComposition.issueNumber} issue(s).`,
      );
    });
  }
});
