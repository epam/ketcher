import { Locator, Page, test, expect } from '@fixtures';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { dragCipLabel } from '@utils/canvas/cipLabels/dragCipLabel';
import { getCipLabelLocator } from '@utils/canvas/cipLabels/getCipLabelLocator';
import { dragEnhancedStereoLabel } from '@utils/canvas/stereoLabels/dragEnhancedStereoLabel';
import { getEnhancedStereoLabelLocator } from '@utils/canvas/stereoLabels/getEnhancedStereoLabelLocator';
import { selectAllStructuresOnCanvas } from '@utils/canvas';
import { dragTo } from '@utils/clicks';
import {
  openFileAndAddToCanvasAsNewProject,
  pasteFromClipboardAndOpenAsNewProject,
} from '@utils/files/readFile';
import { getKet } from '@utils/formats';
import { getBondLocator } from '@utils/macromolecules/polymerBond';

let page: Page;

async function openGlucoseAndButene() {
  // Glucose with (R) on atoms 2 and 6, (S) on atoms 8 and 10, and
  // (E)-2-butene with (E) on bond 13.
  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Chromium-popup/3672-Moving-stereolabels/glucose-and-2-butene-with-cip.ket',
  );
}

async function openWithStereoGroups() {
  // The same structure with stereo groups: or1 on atom 2, &1 on atoms 6 and 8,
  // so atom 8 shows both (S) and &1.
  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Chromium-popup/3672-Moving-stereolabels/glucose-and-2-butene-with-cip-and-stereo-groups.ket',
  );
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('Expected the element on the canvas');
  }
  return box;
}

function expectShift(
  after: { x: number; y: number },
  before: { x: number; y: number },
  shift: { x: number; y: number },
) {
  expect(Math.abs(after.x - before.x - shift.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y - shift.y)).toBeLessThan(2);
}

test.describe('Moving stereo labels', () => {
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });

  test.afterAll(async ({ closePage }) => {
    await closePage();
  });

  test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

  test('Case 1 - Atom CIP label can be dragged without moving its atom', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Dragging an (S) label moves only the label; its atom stays put
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8 60 px left and 60 px down
     * 3. Verify the label moved by that much and the atom did not move
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const label = getCipLabelLocator(page, { atomId: 8 });
    const atom = getAtomLocator(page, { atomId: 8 });
    const labelBefore = await boxOf(label);
    const atomBefore = await boxOf(atom);

    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });

    expectShift(await boxOf(label), labelBefore, { x: -60, y: 60 });
    expectShift(await boxOf(atom), atomBefore, { x: 0, y: 0 });
  });

  test('Case 2 - Bond CIP label can be dragged without moving its bond', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Dragging the (E) label moves only the label; the double bond stays put
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (E) label of bond 13 50 px up
     * 3. Verify the label moved by that much and the bond did not move
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const label = getCipLabelLocator(page, { bondId: 13 });
    const bond = getBondLocator(page, { bondId: 13 });
    const labelBefore = await boxOf(label);
    const bondBefore = await boxOf(bond);

    await dragCipLabel(page, { bondId: 13 }, { x: 0, y: -50 });

    expectShift(await boxOf(label), labelBefore, { x: 0, y: -50 });
    expectShift(await boxOf(bond), bondBefore, { x: 0, y: 0 });
  });

  test('Case 3 - Undo and redo of a label move', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: A label drag is one undo step, and redo moves the label again
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8
     * 3. Undo: the label is back at its default place
     * 4. Redo: the label is at the moved place again
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const label = getCipLabelLocator(page, { atomId: 8 });
    const labelBefore = await boxOf(label);

    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    await CommonTopLeftToolbar(page).undo();
    expectShift(await boxOf(label), labelBefore, { x: 0, y: 0 });

    await CommonTopLeftToolbar(page).redo();
    expectShift(await boxOf(label), labelBefore, { x: -60, y: 60 });
  });

  test('Case 4 - Calculate CIP returns moved labels to their default place', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Calculate CIP resets every moved stereo label
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8 and the (E) label of bond 13
     * 3. Press Calculate CIP
     * 4. Verify both labels are back at their default places
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const atomLabel = getCipLabelLocator(page, { atomId: 8 });
    const bondLabel = getCipLabelLocator(page, { bondId: 13 });
    const atomLabelBefore = await boxOf(atomLabel);
    const bondLabelBefore = await boxOf(bondLabel);

    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    await dragCipLabel(page, { bondId: 13 }, { x: 0, y: -50 });
    await IndigoFunctionsToolbar(page).calculateCIP();

    expectShift(await boxOf(atomLabel), atomLabelBefore, { x: 0, y: 0 });
    expectShift(await boxOf(bondLabel), bondLabelBefore, { x: 0, y: 0 });
  });

  test('Case 5 - A moved label follows its structure', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Moving the whole structure carries a moved label with it
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8
     * 3. Select all and drag the structure 40 px right
     * 4. Verify the label moved with its atom
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    const label = getCipLabelLocator(page, { atomId: 8 });
    const atom = getAtomLocator(page, { atomId: 6 });
    const labelBefore = await boxOf(label);
    const atomBefore = await boxOf(atom);

    await selectAllStructuresOnCanvas(page);
    await dragTo(page, atom, {
      x: atomBefore.x + atomBefore.width / 2 + 40,
      y: atomBefore.y + atomBefore.height / 2,
    });

    expectShift(await boxOf(atom), atomBefore, { x: 40, y: 0 });
    expectShift(await boxOf(label), labelBefore, { x: 40, y: 0 });
  });

  test('Case 6 - Moving labels does not change the saved KET', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Label positions are not saved, so the KET stays the same
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Read the KET
     * 3. Drag the (S) label of atom 8 and the (E) label of bond 13
     * 4. Verify the KET is unchanged
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const ketBefore = await getKet(page);

    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    await dragCipLabel(page, { bondId: 13 }, { x: 0, y: -50 });

    expect(await getKet(page)).toEqual(ketBefore);
  });

  test('Case 7 - A reopened structure shows labels at their default place', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Opening the saved KET again draws the labels at their default place
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8 and read the KET
     * 3. Open that KET as a new project
     * 4. Verify the label is at its default place
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const label = getCipLabelLocator(page, { atomId: 8 });
    const labelBefore = await boxOf(label);
    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    const savedKet = await getKet(page);

    await pasteFromClipboardAndOpenAsNewProject(page, savedKet);

    expectShift(await boxOf(label), labelBefore, { x: 0, y: 0 });
  });

  test('Case 8 - Dragging an atom still moves the atom', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: A press on an atom outside its label still moves the atom
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag ring atom 10 15 px into the ring
     * 3. Verify the atom moved
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const atom = getAtomLocator(page, { atomId: 10 });
    const atomBefore = await boxOf(atom);

    await dragTo(page, atom, {
      x: atomBefore.x + atomBefore.width / 2 + 15,
      y: atomBefore.y + atomBefore.height / 2 - 15,
    });

    expectShift(await boxOf(atom), atomBefore, { x: 15, y: -15 });
  });

  test('Case 9 - A moved label keeps its place after switching to Macromolecules and back', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Switching editor modes keeps a moved label where the user put it
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels
     * 2. Drag the (S) label of atom 8
     * 3. Switch to Macromolecules mode and back to Molecules mode
     * 4. Verify the label is still at the moved place
     *
     * Version 3.23.0
     */
    await openGlucoseAndButene();
    const label = getCipLabelLocator(page, { atomId: 8 });
    await dragCipLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    const labelMoved = await boxOf(label);

    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();

    expectShift(await boxOf(label), labelMoved, { x: 0, y: 0 });
  });

  test('Case 10 - Enhanced-stereo label can be dragged without moving its atom', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Dragging an &1 label moves only the label; its atom stays put
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels and stereo groups
     * 2. Drag the &1 label of atom 8 60 px left and 60 px down
     * 3. Verify the label moved by that much and the atom did not move
     *
     * Version 3.23.0
     */
    await openWithStereoGroups();
    const label = getEnhancedStereoLabelLocator(page, { atomId: 8 });
    const atom = getAtomLocator(page, { atomId: 8 });
    const labelBefore = await boxOf(label);
    const atomBefore = await boxOf(atom);

    await dragEnhancedStereoLabel(page, { atomId: 8 }, { x: -60, y: 60 });

    expectShift(await boxOf(label), labelBefore, { x: -60, y: 60 });
    expectShift(await boxOf(atom), atomBefore, { x: 0, y: 0 });
  });

  test('Case 11 - Moving an enhanced-stereo label keeps the CIP label in place', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Dragging the &1 label of an atom leaves its (S) label where it was
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels and stereo groups
     * 2. Drag the &1 label of atom 8
     * 3. Verify the (S) label of atom 8 did not move
     *
     * Version 3.23.0
     */
    await openWithStereoGroups();
    const cipLabel = getCipLabelLocator(page, { atomId: 8 });
    const cipLabelBefore = await boxOf(cipLabel);

    await dragEnhancedStereoLabel(page, { atomId: 8 }, { x: -60, y: 60 });

    expectShift(await boxOf(cipLabel), cipLabelBefore, { x: 0, y: 0 });
  });

  test('Case 12 - Calculate CIP returns a moved enhanced-stereo label to its default place', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Calculate CIP resets a moved &1 label
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels and stereo groups
     * 2. Drag the &1 label of atom 8
     * 3. Press Calculate CIP
     * 4. Verify the label is back at its default place
     *
     * Version 3.23.0
     */
    await openWithStereoGroups();
    const label = getEnhancedStereoLabelLocator(page, { atomId: 8 });
    const labelBefore = await boxOf(label);

    await dragEnhancedStereoLabel(page, { atomId: 8 }, { x: -60, y: 60 });
    await IndigoFunctionsToolbar(page).calculateCIP();

    expectShift(await boxOf(label), labelBefore, { x: 0, y: 0 });
  });

  test('Case 13 - Moving an enhanced-stereo label does not change the saved KET', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/3672
     * Description: Enhanced-stereo label positions are not saved, so the KET stays the same
     * Scenario:
     * 1. Open glucose and (E)-2-butene with CIP labels and stereo groups
     * 2. Read the KET
     * 3. Drag the &1 label of atom 8
     * 4. Verify the KET is unchanged
     *
     * Version 3.23.0
     */
    await openWithStereoGroups();
    const ketBefore = await getKet(page);

    await dragEnhancedStereoLabel(page, { atomId: 8 }, { x: -60, y: 60 });

    expect(await getKet(page)).toEqual(ketBefore);
  });
});
