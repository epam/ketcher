import { expect, Page } from '@playwright/test';
import { test } from '@fixtures';
import { pasteFromClipboardAndOpenAsNewProject } from '@utils/files/readFile';
import {
  MonomerType,
  PresetType,
  getVisibleCanvas,
  takeEditorScreenshot,
  takeElementScreenshot,
} from '@utils/index';
import {
  CreateMonomerDialog,
  selectAtomAndBonds,
} from '@tests/pages/molecules/canvas/CreateMonomerDialog';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import {
  NucleotideNaturalAnalogue,
  MonomerType as MonomerTypeInDropdown,
} from '@tests/pages/constants/createMonomerDialog/Constants';
import { NucleotidePresetSection } from '@tests/pages/molecules/canvas/createMonomer/NucleotidePresetSection';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { Library } from '@tests/pages/macromolecules/Library';
import { Sugar } from '@tests/pages/constants/monomers/Sugars';
import { Base } from '@tests/pages/constants/monomers/Bases';
import { Phosphate } from '@tests/pages/constants/monomers/Phosphates';
import { Preset } from '@tests/pages/constants/monomers/Presets';
import { NotificationMessageBanner } from '@tests/pages/molecules/canvas/createMonomer/NotificationMessageBanner';
import { ErrorMessage } from '@tests/pages/constants/notificationMessageBanner/Constants';
import { NucleotidePresetTab } from '@tests/pages/molecules/canvas/createMonomer/constants/nucleiotidePresetSection/Constants';
import { getMonomerLocator } from '@utils/macromolecules/monomer';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { ConfirmationMessageDialog } from '@tests/pages/molecules/canvas/ConfirmationMessageDialog';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { MonomerWizardOption } from '@tests/pages/constants/contextMenu/Constants';
import { NotificationBannerOnMicro } from '@tests/pages/molecules/canvas/NotificationBannerOnMicro';
import { pageReloadMicro } from '@utils/common/helpers';

// Default component codes are derived from the preset name (e.g. "<name>S")
// and preset names must be unique, since all tests share one page.
const getPresetWithDefaultComponents = (alias: string): PresetType => ({
  ...Preset.PresetWithDefaultComponents,
  alias,
  testId: `${alias}_${alias}B_${alias}S_${alias}P`,
  sugar: {
    ...Preset.PresetWithDefaultComponents.sugar,
    alias: `${alias}S`,
    testId: `${alias}S___${alias}S`,
  },
  base: {
    monomerType: MonomerType.Base,
    alias: `${alias}B`,
    testId: `${alias}B___${alias}B`,
  },
  phosphate: {
    monomerType: MonomerType.Phosphate,
    alias: `${alias}P`,
    testId: `${alias}P___${alias}P`,
  },
});

let page: Page;
let dialog: ReturnType<typeof CreateMonomerDialog>;
let presetSection: ReturnType<typeof NucleotidePresetSection>;
let confirmModal: ReturnType<typeof ConfirmationMessageDialog>;

test.beforeAll(async ({ initMoleculesCanvas }) => {
  page = await initMoleculesCanvas();
  dialog = CreateMonomerDialog(page);
  presetSection = NucleotidePresetSection(page);
  confirmModal = ConfirmationMessageDialog(page);
});

test.afterAll(async ({ closePage }) => {
  await closePage();
});

test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

test.describe('Hidden components in nucleotide preset wizard', () => {
  test.beforeEach(async () => {
    // The canvas fixture clears storage, so reload the editor's library journal.
    await pageReloadMicro(page);
  });

  test('Components saved but hidden in Library', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8857
     * Description: Create nucleotide preset with Sugar/Base/Phosphate filled
     *  and check that only preset is visible in Library, components are hidden.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Press "Create Monomer" button
     *      4. Fill in Preset name with test data
     *      5. Fill in Sugar, Base, and Phosphate tabs with test data (only mandatory fields)
     *      6. Press "Submit" button
     *      7. Open Macromolecules canvas
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName(Preset.Preset.alias);
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
      code: Sugar.Sugar.alias,
      name: 'Sugar Test monomer',
      HELMAlias: 'SugAlias',
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
      code: Base.Base.alias,
      name: 'Base Test monomer',
      naturalAnalogue: NucleotideNaturalAnalogue.A,
      HELMAlias: 'BaseAlias',
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
      code: Phosphate.Phosphate.alias,
      name: 'Phosphate Test monomer',
      HELMAlias: 'PhosAlias',
    });
    await dialog.submit();
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();

    expect(await Library(page).isMonomerExist(Preset.Preset)).toBeTruthy();
    expect(await Library(page).isMonomerExist(Sugar.Sugar)).toBeFalsy();
    expect(await Library(page).isMonomerExist(Base.Base)).toBeFalsy();
    expect(await Library(page).isMonomerExist(Phosphate.Phosphate)).toBeFalsy();
  });

  test('Nucleotide preset can be added to canvas after creation', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8857
     * Description: Create a nucleotide preset and add it to canvas from library in macro mode.
     * Case:
     *      1. Open Macromolecules canvas
     *      2. Check that preset does not exist in library
     *      3. Open Molecules canvas
     *      4. Load molecule on canvas
     *      5. Press "Create Monomer" button
     *      6. Fill in Preset name with test data
     *      7. Fill in Sugar, Base, and Phosphate tabs with test data (only mandatory fields)
     *      8. Press "Submit" button
     *      9. Open Macromolecules canvas
     *      10. Clear canvas
     *      11. Add created preset to canvas from library
     *
     * Version 3.12
     */
    const presetData = getPresetWithDefaultComponents('PresetOnCanvas');

    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();

    await expect(Library(page).isMonomerExist(presetData)).resolves.toBeFalsy();

    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName(presetData.alias);
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
    });
    await dialog.submit();
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopLeftToolbar(page).clearCanvas();
    await Library(page).dragMonomerOnCanvas(presetData, {
      x: 0,
      y: 0,
      fromCenter: true,
    });

    const sugarLocator = getMonomerLocator(page, {
      monomerAlias: presetData.sugar.alias,
    });
    const baseLocator = getMonomerLocator(page, {
      monomerAlias: presetData.base?.alias,
    });
    const phosphateLocator = getMonomerLocator(page, {
      monomerAlias: presetData.phosphate?.alias,
    });

    expect(await sugarLocator.count()).toBe(1);
    expect(await baseLocator.count()).toBe(1);
    expect(await phosphateLocator.count()).toBe(1);
  });

  test('Nucleotide preset can be created with default values of components', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8775
     * Description: Create a nucleotide preset with default values of components fields
     *  and check that they added to canvas and represented as monomers with appropriate properties in macromolecules mode.
     * Case:
     *      1. Open Macromolecules canvas
     *      2. Open Molecules canvas
     *      3. Load molecule on canvas
     *      4. Press "Create Monomer" button
     *      5. Fill in Preset name with test data
     *      6. Fill in Sugar, Base, and Phosphate tabs with test data (only mandatory fields)
     *      7. Press "Submit" button
     *      8. Open Macromolecules canvas
     *
     * Version 3.12
     */
    const presetData = getPresetWithDefaultComponents('PresetDefaults');

    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName(presetData.alias);
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
    });
    await dialog.submit();
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();

    const sugarLocator = getMonomerLocator(page, {
      monomerAlias: presetData.sugar.alias,
      monomerType: MonomerType.Sugar,
    });
    const baseLocator = getMonomerLocator(page, {
      monomerAlias: presetData.base?.alias,
      monomerType: MonomerType.Base,
      naturalAnalogue: 'X',
    });
    const phosphateLocator = getMonomerLocator(page, {
      monomerAlias: presetData.phosphate?.alias,
      monomerType: MonomerType.Phosphate,
    });

    expect(await sugarLocator.count()).toBe(1);
    expect(await baseLocator.count()).toBe(1);
    expect(await phosphateLocator.count()).toBe(1);
  });

  test('Using of non-unique aliases for components do not block preset creation; library items remain visible', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8857
     * Description: Use existing/duplicate aliases for Sugar/Base/Phosphate while creating a preset.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Press "Create Monomer" button
     *      4. Fill in Preset name with test data
     *      4. Fill in Sugar, Base, and Phosphate tabs with data which already exist in library (only mandatory fields)
     *      5. Press "Submit" button
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('PresetNonUniqueAliases');
    // Use known library aliases to simulate non-unique codes
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
      code: Sugar.R.alias,
      name: 'Sugar Name',
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
      code: Base.A.alias,
      name: 'Base Name',
      naturalAnalogue: NucleotideNaturalAnalogue.A,
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
      code: Phosphate.P.alias,
      name: 'Phosphate Name',
    });

    await dialog.submit();
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();

    expect(
      await Library(page).isMonomerExist({
        ...Preset.A,
        alias: 'PresetNonUniqueAliases',
      }),
    ).toBeTruthy();
    expect(await Library(page).isMonomerExist(Sugar.R)).toBeTruthy();
    expect(await Library(page).isMonomerExist(Base.A)).toBeTruthy();
    expect(await Library(page).isMonomerExist(Phosphate.P)).toBeTruthy();
  });

  test('Formatting checks enforced for component properties', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8857
     * Description: Set invalid formatted symbols for Sugar/Base/Phosphate components and check validation on submit.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Press "Create Monomer" button
     *      4. Fill in Preset name with test data
     *      4. Fill in Sugar, Base, and Phosphate tabs with invalid data (only mandatory fields)
     *      5. Press "Submit" button
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('PresetInvalidComponents');

    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
      code: '<invalid name>',
      name: 'Sugar Name',
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
      code: '<invalid name>',
      name: 'Base Name',
      naturalAnalogue: NucleotideNaturalAnalogue.A,
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
      code: '<invalid name>',
      name: 'Phosphate Name',
    });

    await dialog.submit();

    expect(
      await NotificationMessageBanner(
        page,
        ErrorMessage.invalidSymbol,
      ).getNotificationMessage(),
    ).toEqual(
      'The monomer code must consist only of uppercase and lowercase letters, numbers, hyphens (-), underscores (_), and asterisks (*).',
    );

    // Verify tab and field error states are shown for components
    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.codeEditbox).toHaveClass(/inputError/);
    await expect(page.getByTestId(NucleotidePresetTab.Sugar)).toHaveClass(
      /errorTab/,
    );

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.codeEditbox).toHaveClass(/inputError/);
    await expect(page.getByTestId(NucleotidePresetTab.Base)).toHaveClass(
      /errorTab/,
    );

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.codeEditbox).toHaveClass(
      /inputError/,
    );
    await expect(page.getByTestId(NucleotidePresetTab.Phosphate)).toHaveClass(
      /errorTab/,
    );

    await dialog.discard();
  });
});

test.describe('Wizard exit confirmation for nucleotide preset', () => {
  test('Shows confirmation message after successful preset creation', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8464
     * Description: Create a nucleotide preset and check success message on exit.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Press "Create Monomer" button
     *      4. Fill in Preset name with test data
     *      4. Fill in Sugar, Base, and Phosphate tabs with test data (only mandatory fields)
     *      5. Press "Submit" button
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('PresetExitConfirmation');
    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
    });
    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
    });
    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
    });
    await dialog.submit();

    expect(
      await NotificationBannerOnMicro(page).getNotificationText(),
    ).toContain('The preset was successfully added to the library');
  });
});

test.describe('Type change confirmation for Nucleotide (preset)', () => {
  test('Confirm warning appears when changing type after Nucleotide (preset)', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8849
     * Description: Start preset creation, fill fields, pick another type and check confirmation dialog appears.
     *
     * Case:
     *      1. Open Molecules canvas and load molecule
     *      2. Open wizard and select Nucleotide (preset)
     *      3. Fill Preset name and Sugar minimal fields
     *      4. Open Type drop-down, pick another type (e.g. Sugar)
     *      5. Verify modal title, message, and buttons "Cancel" (default) and "Yes"
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotideMonomer);
    await expect(dialog.typeCombobox).toHaveText('Nucleotide (monomer)');
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await expect(dialog.typeCombobox).toContainText('Nucleotide (preset)');
    await presetSection.setName('Preset');
    await presetSection.setupSugar({ atomIds: [2, 3], bondIds: [2] });
    await dialog.selectType(MonomerTypeInDropdown.Sugar);

    await expect(confirmModal.confirmationModalWindow).toBeVisible();
    await expect(
      confirmModal.confirmationModalWindow.getByText(
        'Changing the type will result in a loss of inputted data. Do you wish to proceed?',
      ),
    ).toBeVisible();

    // Close modal to not affect other tests
    if (await confirmModal.confirmationModalWindow.isVisible()) {
      await confirmModal.ok();
    }
    await dialog.discard();
  });

  test('Type change: press Yes, then select Nucleotide (preset) again and verify fields cleared', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8849
     * Description: Start preset creation, fill fields, pick another type, press Yes, then select preset again and check fields are reset.
     *
     * Case:
     *      1. Open Molecules canvas and load molecule
     *      2. Open wizard and select Nucleotide (preset)
     *      3. Fill Preset name and Sugar minimal fields
     *      4. Pick another type -> confirm modal -> press Yes
     *      5. Select Nucleotide (preset) again
     *      6. Verify Preset and component fields are cleared
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('Preset');
    await presetSection.setupSugar({ atomIds: [2, 3], bondIds: [2] });
    await dialog.selectType(MonomerTypeInDropdown.Sugar);
    await confirmModal.ok();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(presetSection.presetTab.nameEditbox).toHaveValue('');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.codeEditbox).toHaveValue('');

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.codeEditbox).toHaveValue('');

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.codeEditbox).toHaveValue('');

    await dialog.discard();
  });

  test('Type change: press Cancel, verify fields remain intact', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8849
     * Description: Start preset creation, fill fields, pick another type, press Cancel and verify data persists.
     *
     * Case:
     *      1. Open Molecules canvas and load molecule
     *      2. Open wizard and select Nucleotide (preset)
     *      3. Fill Preset name and Sugar minimal fields
     *      4. Pick another type -> confirm modal -> press Cancel
     *      5. Verify current type is still Nucleotide (preset)
     *      6. Verify Preset and component fields are not cleared
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('Preset');
    await presetSection.setupSugar({ atomIds: [1, 2], bondIds: [1] });
    await dialog.selectType(MonomerTypeInDropdown.Base);
    await confirmModal.cancel();

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await expect(presetSection.presetTab.nameEditbox).toHaveValue('Preset');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(dialog.typeCombobox).toContainText('Nucleotide (preset)');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.codeEditbox).toHaveValue('PresetS');

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.codeEditbox).toHaveValue('PresetB');

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.codeEditbox).toHaveValue('PresetP');

    await dialog.discard();
  });
});

test.describe('Mark as... context menu for Nucleotide (preset) components', () => {
  test('Set Sugar/Base/Phosphate via context menu and verify fields are populated', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8850
     * Description: The user can set component structures (continuous selection) using "Mark as a..." > Sugar/Base/Phosphate.
     *
     * Case:
     *      1. Open Molecules canvas and load molecule
     *      2. Open wizard, select Nucleotide (preset)
     *      3. Select a continuous fragment and Mark as a... -> Sugar
     *      4. Select a continuous fragment and Mark as a... -> Base
     *      5. Select a continuous fragment and Mark as a... -> Phosphate
     *      6. Verify atom/bond fields for respective tabs are populated
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await selectAtomAndBonds(page, { atomIds: [0, 1], bondIds: [0] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 0 })).click([
      MonomerWizardOption.MarkAs,
      MonomerWizardOption.Sugar,
    ]);
    await selectAtomAndBonds(page, { atomIds: [2, 3], bondIds: [2] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 2 })).click([
      MonomerWizardOption.MarkAs,
      MonomerWizardOption.Base,
    ]);
    await selectAtomAndBonds(page, { atomIds: [4, 5], bondIds: [4] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 4 })).click([
      MonomerWizardOption.MarkAs,
      MonomerWizardOption.Phosphate,
    ]);

    await takeEditorScreenshot(page);

    await dialog.discard();
  });

  test('Selecting via context menu opens the corresponding component tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8850
     * Description: After marking with "Mark as a...", the corresponding tab opens automatically.
     *
     * Case:
     *      1. Open wizard, select Nucleotide (preset) and ensure another tab is active (Preset)
     *      2. Select a continuous fragment and Mark as a... -> Phosphate
     *      3. Verify Phosphate tab content is shown (fields visible)
     *      4. Select a continuous fragment and Mark as a... -> Base
     *      5. Verify Base tab is active
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    // Ensure Preset tab is initially opened
    await presetSection.openTab(NucleotidePresetTab.Preset);
    await selectAtomAndBonds(page, { atomIds: [2, 3], bondIds: [2] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 2 })).click([
      MonomerWizardOption.MarkAs,
      MonomerWizardOption.Base,
    ]);

    await takeElementScreenshot(page, dialog.nucleotidePresetSection.baseTab);

    await dialog.discard();
  });

  test('Context menu option "Mark as a..." is disabled for non-continuous selection', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8850
     * Description: Non-continuous selection keeps "Mark as a..." present but disabled.
     *
     * Case:
     *      1. Open wizard, select Nucleotide (preset)
     *      2. Select non-continuous atoms (e.g., 0 and 2 in a chain)
     *      3. Open context menu and verify "Mark as a..." is disabled
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await selectAtomAndBonds(page, { atomIds: [0, 2], bondIds: [0] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 0 })).hover(
      MonomerWizardOption.MarkAs,
    );

    await takeEditorScreenshot(page);

    await dialog.discard();
  });

  test('No "Mark as a..." option if monomer type is not Nucleotide (preset)', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8850
     * Description: "Mark as a..." is visible only for Nucleotide (preset) type.
     *
     * Case:
     *      1. Open wizard with default CHEM (or explicitly select CHEM)
     *      2. Open context menu on structure
     *      3. Verify there is no "Mark as a..." item
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.CHEM);
    await selectAtomAndBonds(page, { atomIds: [0, 1], bondIds: [0] });
    await ContextMenu(page, getAtomLocator(page, { atomId: 0 })).open();

    await takeEditorScreenshot(page);

    await dialog.discard();
  });
});

test.describe('Preset code formatting and default component code behavior', () => {
  test('Invalid preset code shows error and highlights Preset tab', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8854
     * Description: Enter invalid preset code, submit, verify error message and red highlight on field and Preset tab.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Open wizard and select Nucleotide (preset)
     *      3. Set Preset code to an invalid value (e.g. "<invalid name>")
     *      4. Press Submit
     *      5. Verify error message and red highlight for Preset code and Preset tab
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
    await presetSection.setName('<invalid name>');
    await dialog.submit();

    expect(
      await NotificationMessageBanner(
        page,
        ErrorMessage.invalidPresetCode,
      ).getNotificationMessage(),
    ).toEqual(
      'The preset code must consist only of uppercase and lowercase letters, numbers, hyphens (-), underscores (_), and asterisks (*).',
    );

    await takeElementScreenshot(page, dialog.nucleotidePresetSection.presetTab);
    await takeElementScreenshot(page, presetSection.presetTab.nameEditbox);

    await dialog.discard();
  });

  test('Setting preset code auto-populates default component codes', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8854
     * Description: Enter preset code and verify default component codes are derived from it.
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Open wizard and select Nucleotide (preset)
     *      3. Enter Preset code "Preset"
     *      4. Verify Sugar/Base/Phosphate codes are "PresetS/B/P"
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);

    await presetSection.setName('Preset');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.codeEditbox).toHaveValue('PresetS');

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.codeEditbox).toHaveValue('PresetB');

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.codeEditbox).toHaveValue('PresetP');

    await dialog.discard();
  });

  test('Manually changed component code is preserved when preset code changes', async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/8854
     * Description: Change Sugar code manually, then change Preset code; Sugar code should remain, others update.
     *
     * Case:
     *      1. Open wizard and select Nucleotide (preset)
     *      2. Set Preset code "Preset"
     *      3. Open Sugar tab and set code to "MySugar"
     *      4. Change Preset code to "Preset2"
     *      5. Verify Sugar code remains "MySugar"
     *      6. Verify Base/Phosphate codes updated to "Preset2B"/"Preset2P"
     *
     * Version 3.12
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await LeftToolbar(page).createMonomer();
    await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);

    await presetSection.setName('Preset');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await presetSection.sugarTab.codeEditbox.fill('MySugar');

    await presetSection.openTab(NucleotidePresetTab.Preset);
    await presetSection.setName('Preset2');

    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.codeEditbox).toHaveValue('MySugar');

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.codeEditbox).toHaveValue('Preset2B');

    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.codeEditbox).toHaveValue(
      'Preset2P',
    );

    await dialog.discard();
  });
});

test('Problematic atom is highlighted in red when Phosphate tab is active', async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/10248
   * Description: An atom assigned to multiple nucleotide components should
   * remain highlighted in red when the corresponding component tab is active.
   *
   * Case:
   *      1. Load a carbon chain
   *      2. Open the monomer creation wizard
   *      3. Select Nucleotide (preset)
   *      4. Define Base and Sugar components
   *      5. Assign one Sugar atom to Phosphate as well
   *      6. Submit while the Phosphate tab is active
   *      7. Verify the shared atom is highlighted in red
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

  await LeftToolbar(page).createMonomer();
  await dialog.selectType(MonomerTypeInDropdown.NucleotidePreset);
  await presetSection.setName('Issue 10248 preset');

  await presetSection.setupBase({
    atomIds: [0, 1],
    bondIds: [0],
    code: 'TESTB',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  });

  await presetSection.setupSugar({
    atomIds: [2, 3, 4],
    bondIds: [2, 3],
    code: 'TESTS',
  });

  await presetSection.setupPhosphate({
    atomIds: [4, 5],
    bondIds: [4],
    code: 'TESTP',
  });

  await dialog.submit();

  await expect(presetSection.phosphateTab).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const sharedAtom = getAtomLocator(page, { atomId: 4 });
  const canvas = await getVisibleCanvas(page);
  const redOutline = canvas.locator('circle[stroke="#f40724"]');
  await expect(redOutline).toBeVisible();
  await expect(redOutline).toHaveCSS('stroke', 'rgb(244, 7, 36)');
  await expect(redOutline).toHaveAttribute(
    'cx',
    (await sharedAtom.getAttribute('cx')) ?? '',
  );
  await expect(redOutline).toHaveAttribute(
    'cy',
    (await sharedAtom.getAttribute('cy')) ?? '',
  );
});
