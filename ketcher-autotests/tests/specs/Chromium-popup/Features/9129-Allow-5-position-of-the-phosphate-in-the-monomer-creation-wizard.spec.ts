/* eslint-disable @typescript-eslint/no-empty-function */
/* eslint-disable no-magic-numbers */
import { Page, test, expect } from '@fixtures';
import { pasteFromClipboardAndOpenAsNewProject } from '@utils/files/readFile';
import { selectAllStructuresOnCanvas } from '@utils/canvas';
import { CreateMonomerDialog } from '@tests/pages/molecules/canvas/CreateMonomerDialog';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import {
  MonomerType,
  NucleotideNaturalAnalogue,
} from '@tests/pages/constants/createMonomerDialog/Constants';
import { NucleotidePresetSection } from '@tests/pages/molecules/canvas/createMonomer/NucleotidePresetSection';
import { NucleotidePresetTab } from '@tests/pages/molecules/canvas/createMonomer/constants/nucleiotidePresetSection/Constants';
import { AttachmentPointOption } from '@tests/pages/molecules/canvas/createMonomer/constants/editConnectionPointPopup/Constants';
import { NotificationMessageBanner } from '@tests/pages/molecules/canvas/createMonomer/NotificationMessageBanner';
import { ErrorMessage } from '@tests/pages/constants/notificationMessageBanner/Constants';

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
 * Loads the structure, selects it, opens the monomer creation wizard
 * and switches its type to Nucleotide (preset).
 */
async function openPresetWizard(smiles: string) {
  await pasteFromClipboardAndOpenAsNewProject(page, smiles);
  await selectAllStructuresOnCanvas(page);
  await LeftToolbar(page).createMonomer();
  await dialog.selectType(MonomerType.NucleotidePreset);
}

/**
 * Marks sugar, base and phosphate of the preset.
 * Terminal leaving atoms (former R-group atoms) stay outside the components.
 */
async function markPresetComponents(components: {
  sugar: { atomIds: number[]; bondIds: number[] };
  base: { atomIds: number[]; bondIds: number[] };
  phosphate: { atomIds: number[]; bondIds: number[] };
}) {
  await presetSection.setupSugar(components.sugar);
  await presetSection.setupBase(components.base);
  await presetSection.setupPhosphate(components.phosphate);
}

test.describe("Autotests: Allow 5' position of the phosphate in the monomer creation wizard", () => {
  test(`Case 1 - Verify that the Position picker with 5'-left and 3'-right states is present on the Phosphate tab of a preset`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: In the Phosphate tab of the attributes panel of a preset, the "Position" picker
     *              is present with two states: 5'-left and 3'-right
     * Scenario:
     * 1. Load CCCCCC on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Open the Phosphate tab
     * 5. Verify that the Position picker is present
     * 6. Verify that the picker has two states: 5'-left and 3'-right
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC');
    await presetSection.openTab(NucleotidePresetTab.Phosphate);

    await expect(presetSection.phosphateTab.positionPicker).toBeVisible();
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toBeVisible();
    await expect(presetSection.phosphateTab.fivePrimePositionButton).toHaveText(
      "5'-left",
    );
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toBeVisible();
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveText("3'-right");

    await dialog.discard();
  });

  test(`Case 2 - Verify that the Position picker is set to 3'-right by default`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: The "Position" picker is set to "3'-right" by default
     * Scenario:
     * 1. Load CCCCCC on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Open the Phosphate tab
     * 5. Verify that 3'-right is selected and 5'-left is not
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC');
    await presetSection.openTab(NucleotidePresetTab.Phosphate);

    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 3 - Verify that the picker is set to 5' when the phosphate has external R1 and no R2`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the user defines a phosphate with external APs, and one of those APs is R1
     *              and none are R2, the phosphate position picker is automatically set to 5'
     * Scenario:
     * 1. Load CCCCCC[*:1] (R1 on the last carbon) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 (with R1) as phosphate
     * 5. Open the Phosphate tab
     * 6. Verify that the Position picker is set to 5'-left
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC[*:1] |$;;;;;;_R1$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 4 - Verify that the picker is set to 3' when the phosphate has external R2 and no R1`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the user defines a phosphate with external APs, and one of those APs is R2
     *              and none are R1, the phosphate position picker is automatically set to 3'
     * Scenario:
     * 1. Load CCCCCC[*:2] (R2 on the last carbon) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 (with R2) as phosphate
     * 5. Open the Phosphate tab
     * 6. Verify that the Position picker is set to 3'-right
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC[*:2] |$;;;;;;_R2$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 5 - Verify that the picker is set to 3' when the sugar has external R1 and no R2`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the user defines a sugar with external APs, and one of those APs is R1
     *              and none are R2, the phosphate position picker is automatically set to 3'
     * Scenario:
     * 1. Load CCC(CC)C[*:1] (R1 on the carbon of the sugar) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2 and 5 (with R1) as sugar, atoms 3-4 as phosphate
     * 5. Open the Phosphate tab
     * 6. Verify that the Position picker is set to 3'-right
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCC(CC)C[*:1] |$;;;;;;_R1$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 5], bondIds: [4] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [3, 4], bondIds: [3] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 6 - Verify that the picker is set to 5' when the sugar has external R2 and no R1`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the user defines a sugar with external APs, and one of those APs is R2
     *              and none are R1, the phosphate position picker is automatically set to 5'
     * Scenario:
     * 1. Load CCC(CC)C[*:2] (R2 on the carbon of the sugar) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2 and 5 (with R2) as sugar, atoms 3-4 as phosphate
     * 5. Open the Phosphate tab
     * 6. Verify that the Position picker is set to 5'-left
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCC(CC)C[*:2] |$;;;;;;_R2$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 5], bondIds: [4] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [3, 4], bondIds: [3] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 7 - Verify that the picker is set to 3' when the sugar and/or the phosphate have both external R1 and R2`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the sugar and/or the phosphate have two external APs - R1 and R2 - the picker is set to 3'
     * Scenario:
     * 1. Load CCC([*:2])(CC)C[*:1] (R1 and R2 on the sugar) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2 and 6 as sugar, atoms 4-5 as phosphate
     * 5. Verify that the Position picker is set to 3'-right
     * 6. Discard the wizard
     * 7. Load CCCCC([*:1])C[*:2] (R1 and R2 on the phosphate) on the Molecules canvas
     * 8. Select the structure and open the monomer creation wizard
     * 9. Select the Nucleotide (preset) type
     * 10. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4 and 6 as phosphate
     * 11. Verify that the Position picker is set to 3'-right
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCC([*:2])(CC)C[*:1] |$;;;_R2;;;;_R1$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 6], bondIds: [5] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();

    await openPresetWizard('CCCCC([*:1])C[*:2] |$;;;;;_R1;;_R2$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 6], bondIds: [5] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 8 - Verify that the picker is set to 3' when the sugar and the phosphate have no external APs or only non-R1 and non-R2 APs`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the sugar and the phosphate don't have any external APs, or only have
     *              non-R1 and non-R2 - the picker is set to 3'
     * Scenario:
     * 1. Load CCCCCC (no attachment points) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 as phosphate
     * 5. Verify that the Position picker is set to 3'-right
     * 6. Discard the wizard
     * 7. Load CCCCC([*:3])C[*:4] (only side attachment points on the phosphate) on the Molecules canvas
     * 8. Select the structure and open the monomer creation wizard
     * 9. Select the Nucleotide (preset) type
     * 10. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4 and 6 as phosphate
     * 11. Verify that the Position picker is set to 3'-right
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();

    await openPresetWizard('CCCCC([*:3])C[*:4] |$;;;;;_R3;;_R4$|');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 6], bondIds: [5] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      presetSection.phosphateTab.fivePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'false');

    await dialog.discard();
  });

  test(`Case 9 - Verify that at 3' position the sugar-phosphate connection is phosphate R1 with OH and sugar R2 with H`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the position picker is set to 3', the connection between sugar and phosphate is:
     *              R1 with LGA OH for the phosphate, and R2 with LGA H for the sugar
     * Scenario:
     * 1. Load CCCCCC on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 as phosphate
     * 5. Verify that the Position picker is set to 3'-right
     * 6. On the Phosphate tab verify the connection attachment point R1 with leaving group OH
     * 7. On the Sugar tab verify the connection attachment point R2 with leaving group H
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(
      presetSection.phosphateTab.threePrimePositionButton,
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R1),
    ).toBeVisible();
    await expect(
      dialog.getAttachmentPointAtomCombobox(AttachmentPointOption.R1),
    ).toHaveText('OH');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R2),
    ).toBeHidden();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R2),
    ).toBeVisible();
    await expect(
      dialog.getAttachmentPointAtomCombobox(AttachmentPointOption.R2),
    ).toHaveText('H');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R1),
    ).toBeHidden();

    await dialog.discard();
  });

  test(`Case 10 - Verify that at 5' position the sugar-phosphate connection is phosphate R2 with OH and sugar R1 with H`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: If the position picker is set to 5', the connection between sugar and phosphate is:
     *              R2 with LGA OH for the phosphate, and R1 with LGA H for the sugar
     * Scenario:
     * 1. Load CCCCCC on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 as phosphate
     * 5. Set the Position picker to 5'-left
     * 6. On the Phosphate tab verify the connection attachment point R2 with leaving group OH
     * 7. On the Sugar tab verify the connection attachment point R1 with leaving group H
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC');
    await markPresetComponents({
      sugar: { atomIds: [2, 3], bondIds: [2] },
      base: { atomIds: [0, 1], bondIds: [0] },
      phosphate: { atomIds: [4, 5], bondIds: [4] },
    });

    await presetSection.setPhosphatePosition('5');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R2),
    ).toBeVisible();
    await expect(
      dialog.getAttachmentPointAtomCombobox(AttachmentPointOption.R2),
    ).toHaveText('OH');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R1),
    ).toBeHidden();

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R1),
    ).toBeVisible();
    await expect(
      dialog.getAttachmentPointAtomCombobox(AttachmentPointOption.R1),
    ).toHaveText('H');
    await expect(
      dialog.getAttachmentPointControlGroup(AttachmentPointOption.R2),
    ).toBeHidden();

    await dialog.discard();
  });

  test('Case 11 - Verify that all error messages related to preset creation remain unchanged', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/12828
     * Description: All error messages related to preset creation remain unchanged
     * Scenario:
     * 1. Load CCCCCC[*:1] (R1 on the phosphate) on the Molecules canvas
     * 2. Select the structure and open the monomer creation wizard
     * 3. Select the Nucleotide (preset) type
     * 4. Mark atoms 0-1 as base, atoms 2-3 as sugar, atoms 4-5 as phosphate, leave the preset code empty
     * 5. Press Submit
     * 6. Verify the error message: "Mandatory fields must be filled."
     * 7. Fill in the preset code and switch the Position picker to 3'-right
     *    (the phosphate R1 is now in conflict with the sugar-phosphate connection)
     * 8. Press Submit
     * 9. Verify the error message: "The bond between sugar and phosphate must be established
     *    between R2 of one monomer and R1 of the other."
     *
     * Version 3.15.0
     */
    await openPresetWizard('CCCCCC[*:1] |$;;;;;;_R1$|');
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
      code: 'Pos5S',
      name: 'Position Sugar',
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
      code: 'Pos5B',
      name: 'Position Base',
      naturalAnalogue: NucleotideNaturalAnalogue.A,
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
      code: 'Pos5P',
      name: 'Position Phosphate',
    });

    await dialog.submit();

    const mandatoryFieldsError = NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    );
    await expect(mandatoryFieldsError.notificationMessageBody).toHaveText(
      'Mandatory fields must be filled.',
    );
    await expect(dialog.window).toBeVisible();

    await presetSection.setName('Pos5');
    await presetSection.setPhosphatePosition('3');
    await dialog.submit();

    const sugarPhosphateConnectionError = NotificationMessageBanner(
      page,
      ErrorMessage.rnaPresetInvalidSugarPhosphateConnectionAttachmentPoints,
    );
    await expect(
      sugarPhosphateConnectionError.notificationMessageBody,
    ).toHaveText(
      'The bond between sugar and phosphate must be established between R2 of one monomer and R1 of the other.',
    );
    await expect(dialog.window).toBeVisible();

    await dialog.discard();
  });
});
