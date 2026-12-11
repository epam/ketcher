/* eslint-disable @typescript-eslint/no-empty-function */
import { Page, test, expect } from '@fixtures';
import {
  pasteFromClipboardAndOpenAsNewProject,
  takeElementScreenshot,
} from '@utils';
import { waitForRender } from '@utils/common/loaders/waitForRender';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getBondLocator } from '@utils/macromolecules/polymerBond';
import { CreateMonomerDialog } from '@tests/pages/molecules/canvas/CreateMonomerDialog';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { MicroBondTool } from '@tests/pages/constants/bondSelectionTool/Constants';
import { MonomerType as MonomerTypeInDropdown } from '@tests/pages/constants/createMonomerDialog/Constants';
import { NucleotidePresetSection } from '@tests/pages/molecules/canvas/createMonomer/NucleotidePresetSection';
import { NucleotidePresetTab } from '@tests/pages/molecules/canvas/createMonomer/constants/nucleiotidePresetSection/Constants';
import {
  AttachmentPointAtom,
  AttachmentPointOption,
} from '@tests/pages/molecules/canvas/createMonomer/constants/editConnectionPointPopup/Constants';

let page: Page;
let dialog: ReturnType<typeof CreateMonomerDialog>;
let presetSection: ReturnType<typeof NucleotidePresetSection>;

test.beforeAll(async ({ initMoleculesCanvas }) => {
  page = await initMoleculesCanvas();
  dialog = CreateMonomerDialog(page);
  presetSection = NucleotidePresetSection(page);
});

test.afterAll(async ({ closePage }) => {
  await closePage();
});

test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

/**
 * Opens the preset wizard on a structure where only external APs carry leaving groups:
 * sugar R1 (atom 1, leaving atom 0) and phosphate R2 (atom 6, leaving atom 7).
 * Sugar = atoms 1, 2; Base = atoms 3, 4; Phosphate = atoms 5, 6.
 * Sugar–base bond id 2 (atoms 2–3), sugar–phosphate bond id 4 (atoms 2–5).
 * The phosphate position is set to 3', so the internal APs are sugar R3 / base R1
 * and sugar R2 / phosphate R1.
 */
async function openPresetWithExternalAttachmentPoints() {
  await pasteFromClipboardAndOpenAsNewProject(
    page,
    '[*:1]CC(CC)CC[*:2] |$_R1;;;;;;;_R2$|',
  );
  await LeftToolbar(page).createMonomer();
  await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
  await presetSection.setupBase({ atomIds: [3, 4], bondIds: [3] });
  await presetSection.setupSugar({ atomIds: [1, 2], bondIds: [1] });
  await presetSection.setupPhosphate({ atomIds: [5, 6], bondIds: [5] });
  await presetSection.setPhosphatePosition('3');
}

/**
 * Opens the preset wizard on a structure where the sugar–base bond is also
 * covered by leaving groups: sugar R3 (atom 1, leaving atom 2) and
 * base R1 (atom 3, leaving atom 4). Phosphate R2 (atom 7, leaving atom 8) is external.
 * Sugar = atoms 0, 1; Base = atoms 3, 5; Phosphate = atoms 6, 7.
 * Sugar–base bond id 2 (atoms 1–3), sugar–phosphate bond id 5 (atoms 1–6).
 */
async function openPresetWithConnectedLeavingGroups() {
  await pasteFromClipboardAndOpenAsNewProject(
    page,
    'CC([*:3])(C([*:1])C)CC[*:2] |$;;_R3;;_R1;;;;_R2$|',
  );
  await LeftToolbar(page).createMonomer();
  await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
  await presetSection.setupBase({ atomIds: [3, 5], bondIds: [4] });
  await presetSection.setupSugar({ atomIds: [0, 1], bondIds: [0] });
  await presetSection.setupPhosphate({ atomIds: [6, 7], bondIds: [6] });
}

async function eraseBond(bondId: number) {
  await CommonLeftToolbar(page).erase();
  await waitForRender(page, async () => {
    await getBondLocator(page, { bondId }).click({ force: true });
  });
}

async function drawBondBetweenAtoms(fromAtomId: number, toAtomId: number) {
  await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
  await getAtomLocator(page, { atomId: fromAtomId }).hover({ force: true });
  await page.mouse.down();
  await getAtomLocator(page, { atomId: toAtomId }).hover({ force: true });
  await waitForRender(page, async () => {
    await page.mouse.up();
  });
}

test.describe('Show attachment points in the attributes panel when defining presets', () => {
  test('Case 1 - Each component tab displays all attachment points associated with that component', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Each monomer component tab (sugar, base, phosphate) displays all attachment points (APs)
     * associated with that component in the attributes panel
     * Scenario:
     * 1. Load a structure with R1 and R2 leaving groups and open the Monomer Creation Wizard
     * 2. Select 'Nucleotide (preset)' type and mark Base, Sugar and Phosphate, set the phosphate position to 3'
     * 3. Open the Sugar tab - verify R1 (external), R3 (to base) and R2 (to phosphate) are shown
     * 4. Open the Base tab - verify R1 (to sugar) is shown
     * 5. Open the Phosphate tab - verify R2 (external) and R1 (to sugar) are shown
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r3ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(2);

    await dialog.discard();
  });

  test('Case 2 - All attachment points shown in component tabs are editable', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: All APs shown in component tabs are editable (R-group and leaving group values can be changed)
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined
     * 2. In the Sugar tab change the leaving group of R1 to OH
     * 3. In the Phosphate tab change the leaving group of R2 to OH and rename R2 to R3
     * 4. Verify the new values are shown in the attributes panel
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r1NameCombobox).not.toHaveClass(/Mui-disabled/);
    await expect(dialog.r1AtomCombobox).not.toHaveClass(/Mui-disabled/);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R1,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r1AtomCombobox).toContainText('OH');

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R2,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r2AtomCombobox).toContainText('OH');
    await dialog.changeAttachmentPointName({
      oldName: AttachmentPointOption.R2,
      newName: AttachmentPointOption.R3,
    });
    await expect(dialog.r3ControlGroup).toBeVisible();
    await expect(dialog.r3AtomCombobox).toContainText('OH');
    await expect(dialog.r2ControlGroup).toHaveCount(0);

    await dialog.discard();
  });

  test('Case 3 - Preset tab shows only attachment points not occupied by internal bonds', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: The preset tab shows only APs that are not occupied by default internal bonds (free/external APs only)
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined
     * 2. Open the Preset tab
     * 3. Verify only the external R1 (sugar) and R2 (phosphate) are shown
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r3ControlGroup).toHaveCount(0);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(2);

    await dialog.discard();
  });

  test('Case 4 - Sugar-phosphate and sugar-base attachment points are not shown in the preset tab when bonds are intact', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: APs connecting sugar–phosphate and sugar–base are NOT shown in the preset tab when those bonds are intact
     * Scenario:
     * 1. Load a structure where the sugar–base bond atoms also carry leaving groups (sugar R3, base R1)
     * 2. Open the preset wizard and define Base, Sugar and Phosphate
     * 3. Open the Preset tab - verify R3 and R1 are not shown, only the external R2 is shown
     * 4. Open the Sugar and Base tabs - verify R3 and R1 are shown there
     *
     * Version 3.16.0
     */
    await openPresetWithConnectedLeavingGroups();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r1ControlGroup).toHaveCount(0);
    await expect(dialog.r3ControlGroup).toHaveCount(0);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r3ControlGroup.first()).toBeVisible();

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(dialog.r1ControlGroup.first()).toBeVisible();

    await dialog.discard();
  });

  test('Case 5 - Deleting the sugar-base bond shows the two internal attachment points in the preset tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Deleting the bond between sugar and base causes the two previously internal APs to appear in the preset tab
     * Scenario:
     * 1. Open the preset wizard on a structure where the sugar–base bond atoms carry leaving groups
     * 2. Verify the Preset tab shows only R2
     * 3. Delete the bond between Sugar and Base
     * 4. Verify the Preset tab now shows R1 (base), R2 (phosphate) and R3 (sugar)
     *
     * Version 3.16.0
     */
    await openPresetWithConnectedLeavingGroups();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await eraseBond(2);
    await eraseBond(5);

    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r3ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await dialog.discard();
  });

  test('Case 6 - Re-connecting sugar and base hides their attachment points from the preset tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Re-connecting sugar and base (and removing LGAs) causes those APs to disappear from
     * the preset tab and remain only in their respective component tabs
     * Scenario:
     * 1. Open the preset wizard on a structure where the sugar–base bond atoms carry leaving groups
     * 2. Delete the bond between Sugar and Base - R1 and R3 appear in the Preset tab
     * 3. Draw the bond between Sugar and Base again
     * 4. Verify R1 and R3 disappear from the Preset tab
     * 5. Verify R3 is shown in the Sugar tab and R1 in the Base tab
     *
     * Removing the leaving group atoms is not automated: deleting a leaving atom lets the wizard
     * pick another terminal atom of the component as the leaving atom, which makes the result
     * depend on the structure, not on the feature (https://github.com/epam/ketcher/issues/9983).
     *
     * Version 3.16.0
     */
    await openPresetWithConnectedLeavingGroups();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await eraseBond(2);
    await eraseBond(5);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await drawBondBetweenAtoms(1, 3);

    await expect(dialog.r1ControlGroup).toHaveCount(0);
    await expect(dialog.r3ControlGroup).toHaveCount(0);
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r3ControlGroup.first()).toBeVisible();

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(dialog.r1ControlGroup.first()).toBeVisible();

    await dialog.discard();
  });

  test('Case 7 - R-group selector for internal attachment points is disabled', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: The R-group selector for internal APs (sugar–phosphate and sugar–base connectors) is disabled
     * in the attributes panel
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined and the phosphate position set
     * 2. Open the Sugar tab - verify the R-group selectors of R3 (to base) and R2 (to phosphate) are disabled,
     *    and the R-group selector of the external R1 is enabled
     * 3. Open the Base tab - verify the R-group selector of R1 (to sugar) is disabled
     * 4. Open the Phosphate tab - verify the R-group selector of R1 (to sugar) is disabled
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r3NameCombobox).toHaveClass(/Mui-disabled/);
    await expect(dialog.r2NameCombobox).toHaveClass(/Mui-disabled/);
    await expect(dialog.r1NameCombobox).not.toHaveClass(/Mui-disabled/);

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(dialog.r1NameCombobox).toHaveClass(/Mui-disabled/);

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(dialog.r1NameCombobox).toHaveClass(/Mui-disabled/);
    await expect(dialog.r2NameCombobox).not.toHaveClass(/Mui-disabled/);

    await dialog.discard();
  });

  test('Case 8 - Disabled R-group selector of an internal attachment point has a tooltip', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Hovering over a disabled R-group selector on an internal AP displays the tooltip:
     * "Attachment point numbers of internal attachment points determined by the phosphate position switcher."
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined and the phosphate position set
     * 2. Open the Sugar tab and hover the disabled R-group selector of R3
     * 3. Verify the tooltip text
     *
     * The tooltip is a native browser title, so the test checks the title of the selector.
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await dialog.r3NameCombobox.hover();
    await expect(dialog.r3NameCombobox).toHaveAttribute(
      'title',
      'Attachment point numbers of internal attachment points determined by the phosphate position switcher.',
    );

    await dialog.discard();
  });

  test('Case 9 - Leaving group menu for internal attachment points remains enabled and editable', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: The leaving group menu for internal APs remains enabled and editable
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined and the phosphate position set
     * 2. Open the Sugar tab - verify the leaving group menu of the internal R3 is enabled
     * 3. Change the leaving group of R3 to OH and verify the new value
     * 4. Open the Base tab and change the leaving group of the internal R1 to OH, verify the new value
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.r3AtomCombobox).not.toHaveClass(/Mui-disabled/);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R3,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r3AtomCombobox).toContainText('OH');

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(dialog.r1AtomCombobox).not.toHaveClass(/Mui-disabled/);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R1,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r1AtomCombobox).toContainText('OH');

    await dialog.discard();
  });

  test('Case 10 - Preset tab attachment point list updates dynamically when bonds are added or removed', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Preset tab AP list updates dynamically (without page reload) when bonds between components
     * are added or removed
     * Scenario:
     * 1. Open the preset wizard on a structure where the sugar–base bond atoms carry leaving groups
     * 2. Keep the Preset tab open and verify it shows one AP
     * 3. Delete the sugar–base bond - verify the list grows to three APs
     * 4. Draw the sugar–base bond again - verify the list goes back to one AP
     * 5. Delete the sugar–base bond again - verify the list grows to three APs
     *
     * Version 3.16.0
     */
    await openPresetWithConnectedLeavingGroups();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await eraseBond(2);
    await eraseBond(5);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await drawBondBetweenAtoms(1, 3);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);

    await CommonLeftToolbar(page).erase();
    await waitForRender(page, async () => {
      await getBondLocator(page, { fromAtomId: 1, toAtomId: 3 })
        .or(getBondLocator(page, { fromAtomId: 3, toAtomId: 1 }))
        .click({ force: true });
    });
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await dialog.discard();
  });

  test('Case 11 - Preset with no free attachment points shows an empty list in the preset tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: A preset with no free APs (all components fully connected) shows an empty AP list in the preset tab
     * Scenario:
     * 1. Load a chain without leaving groups (CCCCCC) and open the Monomer Creation Wizard
     * 2. Select 'Nucleotide (preset)' and define Base, Sugar and Phosphate
     * 3. Open the Preset tab and verify no APs are shown
     *
     * Version 3.16.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');
    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setupBase({ atomIds: [0, 1], bondIds: [0] });
    await presetSection.setupSugar({ atomIds: [2, 3], bondIds: [2] });
    await presetSection.setupPhosphate({ atomIds: [4, 5], bondIds: [4] });
    await presetSection.setPhosphatePosition('3');

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(presetSection.presetTab.nameEditbox).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(0);

    await dialog.discard();
  });

  test('Case 12 - Preset with all bonds between components deleted shows all component attachment points in the preset tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: A preset where all bonds are deleted shows all component APs promoted to the preset tab
     * Scenario:
     * 1. Open the preset wizard on a structure where the sugar–base bond atoms carry leaving groups
     * 2. Delete the sugar–base and sugar–phosphate bonds
     * 3. Open the Preset tab and verify R1 (base), R2 (phosphate) and R3 (sugar) are all shown
     *
     * Version 3.16.0
     */
    await openPresetWithConnectedLeavingGroups();

    await eraseBond(2);
    await eraseBond(5);

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r3ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(3);

    await dialog.discard();
  });

  test('Case 13 - Editing an attachment point in a component tab does not change the preset tab visibility', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Editing an AP value (leaving group or R-group) in a component tab does not incorrectly alter
     * the preset tab AP visibility
     * Scenario:
     * 1. Open the preset wizard with Base, Sugar and Phosphate defined and the phosphate position set
     * 2. Verify the Preset tab shows R1 and R2
     * 3. In the Sugar tab change the leaving group of R1 and of the internal R3 to OH
     * 4. Open the Preset tab and verify it still shows only R1 and R2
     *
     * Version 3.16.0
     */
    await openPresetWithExternalAttachmentPoints();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(2);

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R1,
      newAtom: AttachmentPointAtom.OH,
    });
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R3,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r1AtomCombobox).toContainText('OH');
    await expect(dialog.r3AtomCombobox).toContainText('OH');

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.r1ControlGroup).toBeVisible();
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r3ControlGroup).toHaveCount(0);
    await expect(dialog.attachmentPointControlGroups).toHaveCount(2);
    await expect(dialog.r1AtomCombobox).toContainText('OH');

    await dialog.discard();
  });

  test('Case 14 - Attachment points are shown and editable when only phosphate is defined in the preset', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: AP display and editability behave correctly when only one component (e.g., phosphate only)
     * is present in the preset
     * Scenario:
     * 1. Load a structure with R1 and R2 leaving groups and open the Monomer Creation Wizard
     * 2. Select 'Nucleotide (preset)' and define only the Phosphate (the atoms with R2)
     * 3. Open the Phosphate tab - verify only R2 is shown and both of its selectors are enabled
     * 4. Change the leaving group of R2 to OH and verify the new value
     * 5. Open the Preset tab - verify R2 is shown there
     *
     * Version 3.16.0
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[*:1]CC(CC)CC[*:2] |$_R1;;;;;;;_R2$|',
    );
    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setupPhosphate({ atomIds: [5, 6], bondIds: [5] });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.attachmentPointControlGroups).toHaveCount(1);
    await expect(dialog.r2NameCombobox).not.toHaveClass(/Mui-disabled/);
    await expect(dialog.r2AtomCombobox).not.toHaveClass(/Mui-disabled/);
    await dialog.changeAttachmentPointAtom({
      attachmentPointName: AttachmentPointOption.R2,
      newAtom: AttachmentPointAtom.OH,
    });
    await expect(dialog.r2AtomCombobox).toContainText('OH');

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(dialog.r2ControlGroup).toBeVisible();
    await expect(dialog.r2AtomCombobox).toContainText('OH');

    await dialog.discard();
  });

  test('Case 15 - Attributes panel renders many attachment points without overlap or truncation', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9983
     * Description: Attributes panel AP section renders correctly with no visual overlap or truncation when
     * a large number of APs are present across all tabs
     * Scenario:
     * 1. Load a structure with five leaving groups (R1–R5) and open the Monomer Creation Wizard
     * 2. Select 'Nucleotide (preset)' and define Base, Sugar and Phosphate, set the phosphate position to 3'
     * 3. Take a screenshot of the wizard on the Preset, Sugar, Base and Phosphate tabs
     *
     * Version 3.16.0
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[*:1]CC([*:3])(C([*:4])C)C([*:5])C[*:2] |$_R1;;;_R3;;_R4;;;_R5;;_R2$|',
    );
    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setupBase({ atomIds: [4, 6], bondIds: [5] });
    await presetSection.setupSugar({ atomIds: [1, 2], bondIds: [1] });
    await presetSection.setupPhosphate({ atomIds: [7, 9], bondIds: [8] });
    await presetSection.setPhosphatePosition('3');

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await takeElementScreenshot(page, dialog.window);

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await takeElementScreenshot(page, dialog.window);

    await presetSection.openTab(NucleotidePresetTab.Base);
    await takeElementScreenshot(page, dialog.window);

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await takeElementScreenshot(page, dialog.window);

    await dialog.discard();
  });
});
