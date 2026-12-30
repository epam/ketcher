import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { Page, test, expect } from '@fixtures';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { ContextMenu } from '@tests/pages/common/ContextMenu';
import { SelectionToolType } from '@tests/pages/constants/areaSelectionTool/Constants';
import {
  selectAllStructuresOnCanvas,
  pasteFromClipboardAndAddToMacromoleculesCanvas,
  MacroFileType,
  takeElementScreenshot,
  takeEditorScreenshot,
  dragMouseTo,
  takeTopToolbarScreenshot,
  selectByAtomAndBondIds,
  clickInTheMiddleOfTheCanvas,
  pasteFromClipboardAndOpenAsNewProject,
  openFileAndAddToCanvasAsNewProject,
  shiftCanvas,
  getVisibleCanvas,
  deleteByKeyboardOnCanvas,
  keyboardPressOnCanvas,
  clickOnCanvas,
  moveMouseAway,
} from '@utils';
import { Library } from '@tests/pages/macromolecules/Library';
import { MacromoleculesTopToolbar } from '@tests/pages/macromolecules/MacromoleculesTopToolbar';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getMonomerLocator } from '@utils/macromolecules/monomer';
import {
  AminoAcidNaturalAnalogue,
  MonomerType,
  NucleotideNaturalAnalogue,
} from '@tests/pages/constants/createMonomerDialog/Constants';
import {
  CreateMonomerDialog,
  ModificationTypeDropdown,
} from '@tests/pages/molecules/canvas/CreateMonomerDialog';
import { NucleotidePresetSection } from '@tests/pages/molecules/canvas/createMonomer/NucleotidePresetSection';
import {
  MicroAtomOption,
  MonomerOnMicroOption,
  MonomerOption,
} from '@tests/pages/constants/contextMenu/Constants';
import { getAbbreviationLocator } from '@utils/canvas/s-group-signes/getAbbreviationLocator';
import { RNASection } from '@tests/pages/constants/library/Constants';
import { TopRightToolbar } from '@tests/pages/molecules/TopRightToolbar';
import { AtomPropertiesDialog } from '@tests/pages/molecules/canvas/AtomPropertiesDialog';
import { ImplicitHCount } from '@tests/pages/constants/atomProperties/Constants';
import { NotificationMessageBanner } from '@tests/pages/molecules/canvas/createMonomer/NotificationMessageBanner';
import { ErrorMessage } from '@tests/pages/constants/notificationMessageBanner/Constants';
import { Preset } from '@tests/pages/constants/monomers/Presets';
import {
  verifyPNGExport,
  verifySMARTSExport,
  verifySVGExport,
} from '@utils/files/receiveFileComparisonData';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { CalculateVariablesPanel } from '@tests/pages/macromolecules/CalculateVariablesPanel';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { SaveStructureDialog } from '@tests/pages/common/SaveStructureDialog';
import { OpenStructureDialog } from '@tests/pages/common/OpenStructureDialog';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';
import { selectElementFromPeriodicTable } from '@tests/pages/molecules/canvas/PeriodicTableDialog';
import { PeriodicTableElement } from '@tests/pages/constants/periodicTableDialog/Constants';
import { selectAreaAndArrangeAsRing } from '@utils/macromolecules/cyclicStructure';
import { EditAbbreviationDialog } from '@tests/pages/molecules/canvas/EditAbbreviation';
import { getArrowLocator } from '@utils/canvas/arrow-signes/getArrowLocator';
import { Peptide } from '@tests/pages/constants/monomers/Peptides';
import { MoleculesFileFormatType } from '@tests/pages/constants/fileFormats/microFileFormats';
import { NucleotidePresetTab } from '@tests/pages/molecules/canvas/createMonomer/constants/nucleiotidePresetSection/Constants';
import { SequenceSymbolOption } from '@tests/pages/constants/contextMenu/Constants';
import { updateMonomersLibraryAndGetLoggedErrors } from '@utils/library/updateLibrary';
import { getSymbolLocator } from '@utils/macromolecules/monomer';
import {
  cutFromCanvasToClipboardByKeyboard,
  pasteFromClipboardToCanvasByKeyboard,
  undoByKeyboard,
} from '@utils/canvas/helpers';
import { ArrowTool } from '@tests/pages/constants/arrowSelectionTool/Constants';
import { copyContentToClipboard } from '@utils/files/readFile';
import { getBondLocator } from '@utils/macromolecules/polymerBond';
import { getKet } from '@utils/formats/formats';
import { ErrorMessageDialog } from '@tests/pages/common/ErrorMessageDialog';
import { Sugar } from '@tests/pages/constants/monomers/Sugars';
import {
  MicroBondTool,
  MicroBondType,
} from '@tests/pages/constants/bondSelectionTool/Constants';
import { collectPageErrors } from '@utils/common/collectPageErrors';
import { pageReload } from '@utils/common/helpers';

let page: Page;

test.describe('Bugs: ketcher-3.15.0', () => {
  test.beforeAll(async ({ initMoleculesCanvas }) => {
    page = await initMoleculesCanvas();
  });
  test.afterEach(async ({ MoleculesCanvas: _ }) => {});

  test.afterAll(async ({ closePage }) => {
    await closePage();
  });

  test('Case 1 — Expand monomer on molecules canvas works wrong if monomer consists of one atom and one leaving group - shows empty structure', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9198
     * Description: Expand monomer on molecules canvas works wrong if monomer consists of one atom and one leaving group - shows empty structure
     *
     * Scenario:
     * 1. Open Macromolecules mode (clean canvas)
     * 2. Load from HELM two peptides connected to each other with R1-R1 connctions: PEPTIDE1{A}|PEPTIDE2{[-Me]}$PEPTIDE2,PEPTIDE1,1:R1-1:R1$$$V2.0
     * 3. Switch to Molecules canvas
     * 4. Call context menu for -Me monomer and click Expand monomer option
     * 5. Verify that monomer label gets replaced with CH3 atom (the content -Me monomer)
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'PEPTIDE1{A}|PEPTIDE2{[-Me]}$PEPTIDE2,PEPTIDE1,1:R1-1:R1$$$V2.0',
    );
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
    const meMonomer = getAbbreviationLocator(page, { name: '-Me' }).first();
    await expect(meMonomer).toBeVisible();
    await page.waitForTimeout(500);
    await ContextMenu(page, meMonomer).click(
      MonomerOnMicroOption.ExpandMonomer,
    );

    await expect(getAbbreviationLocator(page, { name: '-Me' })).toHaveCount(0);

    const expandedCarbon = getAtomLocator(page, { atomLabel: 'C' });
    await expect(expandedCarbon.first()).toBeVisible();
  });

  test('Case 2 — The layout mode dropdown is overlapped by the buttons of the selection tool', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9384
     * Description: The layout mode dropdown is overlapped by the buttons of the selection tool
     *
     * Scenario:
     * 1. Go to Macromolecules mode (clean canvas)
     * 2. Add any two monomers under the layout mode dropdown
     * 3. Select both monomers to display the selection tool
     * 4. Open the layout mode dropdown
     * 5. Verify that the Layout Mode Dropdown and Create Antisense Strand dropdown are fully visible and not overlapped
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{r(A)p.r(C)p.r(G)p}$$$$V2.0',
    );
    await CommonLeftToolbar(page).handTool();
    await page.mouse.move(600, 300);
    await dragMouseTo(page, 700, 50);
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    const monomerA = getMonomerLocator(page, { monomerAlias: 'A' }).first();
    const monomerC = getMonomerLocator(page, { monomerAlias: 'C' }).first();
    await monomerA.click();
    await monomerC.click({ modifiers: ['Shift'] });

    await MacromoleculesTopToolbar(page).expandSwitchLayoutModeDropdown();
    await takeTopToolbarScreenshot(page);

    await MacromoleculesTopToolbar(page).expandCreateAntisenseStrandDropdown();
    await takeTopToolbarScreenshot(page);
  });

  test('Case 3 — Labels for monomer natural analog category is missing if filter applied in Ketcher popup mode', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9407
     * Description: Labels for monomer natural analog category is missing if filter applied in Ketcher popup mode
     *
     * Scenario:
     * 1. Open Ketcher in popup mode
     * 2. Go to Macromolecules canvas
     * 3. Input v symbol to Search by name edit box in the library
     * 4. Go to RNA tab, Bases tab
     * 5. Verify that label for non-ambigouse monomers is shown (U)
     *
     * Version 3.15.0
     */
    await Library(page).setSearchValue('v');
    await Library(page).openRNASection(RNASection.Bases);

    await expect(
      Library(page).rnaTab.rnaAccordion.getByText('U', {
        exact: true,
      }),
    ).toBeVisible();
  });

  test('Case 4 — Search using some AxoLabs aliases fails', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9060
     * Description: Search using some AxoLabs aliases fails
     *
     * Scenario:
     * 1. Go to Macromolecules mode
     * 2. Input (5MdC to the Library search field
     * 3. Verify that dR(5meC)P preset is shown since it has (5MdC) AxoLabs alias
     *
     * Version 3.15.0
     */
    await Library(page).goToMonomerLibraryLocation(Preset.dR_5meC_P);
    await Library(page).setSearchValue('(5MdC');

    await expect(
      Library(page).getMonomerLibraryCardLocator(Preset.dR_5meC_P),
    ).toBeVisible();
  });

  test('Case 5 — Disable molecules/macromolecules switcher and settings when the monomer creation wizard is active', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/8937
     * Description: Disable molecules/macromolecules switcher and settings when the monomer creation wizard is active
     *
     * Scenario:
     * 1. Open Monomer Creation Wizard
     * 2. Input (5MdC to the Library search field
     * 3. Verify that settings and molecules/macromolecules switcher are disabled when the wizard is active. Help and About buttons are enabled.
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'C');
    await LeftToolbar(page).createMonomer();
    const commonTopRightToolbar = CommonTopRightToolbar(page);
    const topRightToolbar = TopRightToolbar(page);
    expect(topRightToolbar.settingsButton).toBeDisabled();
    expect(commonTopRightToolbar.ketcherModeSwitcherCombobox).toBeDisabled();

    expect(commonTopRightToolbar.helpButton).toBeEnabled();
    expect(commonTopRightToolbar.aboutButton).toBeEnabled();
    await CreateMonomerDialog(page).discard();
  });

  test("Case 6 — System don't show Fullscreen/window mode in correct state if user switches mode being in fullscreen mode", async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9420
     * Description: System don't show Fullscreen/window mode in correct state if user switches mode being in fullscreen mode
     *
     * Scenario:
     * 1. Open Molecules canvas (clean canvas)
     * 2. Press Fullscreen mode button (window got expanded to fullscreen - ok)
     * 3. Switch to Macromolecules canvas
     * 4. Verify that Fullscreen mode button state indicates its actual state
     * 5. Verify that pressing the Fullscreen mode button enables the full screen mode
     *
     * Version 3.15.0
     */

    const fullScreenButton = CommonTopRightToolbar(page).fullScreenButton;
    await fullScreenButton.click();
    const commonTopRightToolbar = CommonTopRightToolbar(page);
    await commonTopRightToolbar.turnOnMacromoleculesEditor();
    await expect(fullScreenButton).toBeVisible();
    await takeElementScreenshot(page, fullScreenButton);

    await fullScreenButton.click();
    await expect(fullScreenButton).toBeVisible();
    await takeEditorScreenshot(page, { maxDiffPixels: 100 });
  });

  test('Case 7 — Changing Implicit H count properties through Atom properties dialog works wrong', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/8799
     * Description: Changing Implicit H count properties through Atom properties dialog works wrong
     *
     * Scenario:
     * 1. Open Molecules canvas
     * 2. Put Na atom on the canvas
     * 3. Select atom, r-click on it and select Edit option in context menu to open Atom properties dialog
     * 4. Set Implicit H count query value to 2 and press Apply button
     * 5. Verify that number of attached hydrogens become two since atom has no bond connections and Implicit H count = 2
     *
     * Version 3.15.0
     */

    await pasteFromClipboardAndOpenAsNewProject(page, '[Na]');
    const sodiumAtom = getAtomLocator(page, { atomLabel: 'Na' }).first();
    await expect(sodiumAtom).toBeVisible();
    await ContextMenu(page, sodiumAtom).click(MicroAtomOption.Edit);
    await expect(AtomPropertiesDialog(page).window).toBeVisible();
    await AtomPropertiesDialog(page).setOptions({
      QuerySpecificProperties: {
        ImplicitHCount: ImplicitHCount.Two,
      },
    });

    await verifySMARTSExport(page, '[Na;h2]');
  });

  test('Case 8 — Incorrect selection a part of structure for phosphate when moving mouse from top to bottom', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9102
     * Description: Incorrect selection a part of structure for phosphate when moving mouse from top to bottom
     *
     * Scenario:
     * 1. Open Molecules canvas
     * 2. Load following SMARTS: [#7](-[#6])(/[#7](-[#6])/[#6]/[#7](-[#6])/[#7](-[#6])/[#6]/[#6])/[#6]/[#6]
     * 3. Select whole molecule and create preset having following group of atoms as base, sugar and phosphate:
          Select Base, Sugar and Phosphate from Top to Bottom.
     * 4. Verify that error messages do not appear when we select the part of structure for Phosphate from Top to Bottom and press on Submit.
     *
     * Version 3.15.0
     */

    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[#7](-[#6])(/[#7](-[#6])/[#6]/[#7](-[#6])/[#7](-[#6])/[#6]/[#6])/[#6]/[#6]',
    );
    await CommonLeftToolbar(page).areaSelectionTool();
    await selectAllStructuresOnCanvas(page);
    await LeftToolbar(page).createMonomer();

    const dialog = CreateMonomerDialog(page);
    const presetSection = NucleotidePresetSection(page);

    await dialog.selectType(MonomerType.NucleotidePreset);
    await presetSection.setName('badValence');

    await presetSection.setupBase({
      atomIds: [7, 8, 9, 10],
      bondIds: [7, 8, 9],
    });

    await presetSection.setupSugar({
      atomIds: [2, 3, 4, 5, 6],
      bondIds: [2, 3, 4, 5],
    });

    await presetSection.setupPhosphate({
      atomIds: [0, 1, 11, 12],
      bondIds: [0, 10, 11],
    });

    await dialog.submit();

    await expect(
      NotificationMessageBanner(page, ErrorMessage.invalidRnaPresetStructure)
        .notificationMessageBanner,
    ).toHaveCount(0);

    await expect(
      NotificationMessageBanner(
        page,
        ErrorMessage.rnaPresetAtomsOutsideComponents,
      ).notificationMessageBanner,
    ).toHaveCount(0);

    await expect(
      NotificationMessageBanner(
        page,
        ErrorMessage.rnaPresetInvalidSugarPhosphateConnectionAttachmentPoints,
      ).notificationMessageBanner,
    ).toHaveCount(0);
  });

  test('Case 9 — The monomer is moved after pressing the "Submit" button for any type of monomer', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9105
     * Description: The monomer is moved after pressing the "Submit" button for any type of monomer
     * Scenario:
     * 1. Open Molecules mode (clean canvas)
     * 2. Load following SMARTS: [#7](-[#6])(/[#7](-[#6])/[#6]/[#7](-[#6])/[#7](-[#6])/[#6]/[#6])/[#6]/[#6]
     * 3. Select Base structure
     * 4. Create Monomer icon
     * 5. Select Chem
     * 6. Add Code
     * 7. Submit
     * 8. Verify that the monomer is not moved after pressing the "Submit" button for any type of monomer
     * Version 3.15.0
     */

    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[#7](-[#6])(/[#7](-[#6])/[#6]/[#7](-[#6])/[#7](-[#6])/[#6]/[#6])/[#6]/[#6]',
    );
    await selectByAtomAndBondIds(page, {
      atoms: [10, 9, 8, 7],
      bonds: [9, 8, 7],
    });
    await LeftToolbar(page).createMonomer();
    const dialog = CreateMonomerDialog(page);
    await dialog.setName('test');
    await dialog.setCode('test');
    await dialog.submit();

    await takeEditorScreenshot(page);

    await clickInTheMiddleOfTheCanvas(page);
  });

  test("Case 10 — Implicit H count value doesn't change number of attached hydrogens if applied to carbon (C)", async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9105
     * Description: Implicit H count value doesn't change number of attached hydrogens if applied to carbon (C)
     * Scenario:
     * 1. Open Molecules mode (clean canvas)
     * 2. Add carbon atom on the canvas
     * 3. Open Atom Properties for it and set Implicit H count query property value to 3
     * 4. Verify that the number of attached hydrogens on the canvas got changed to 3
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'C');
    const carbonAtomLocator = getAtomLocator(page, { atomLabel: 'C' }).first();
    await expect(carbonAtomLocator).toBeVisible();
    await ContextMenu(page, carbonAtomLocator).click(MicroAtomOption.Edit);
    await expect(AtomPropertiesDialog(page).window).toBeVisible();
    await AtomPropertiesDialog(page).setOptions({
      QuerySpecificProperties: {
        ImplicitHCount: ImplicitHCount.Three,
      },
    });

    await verifySMARTSExport(page, '[#6;h3]');
  });

  test('Case 11 — AxoLabs alias is missing from library preset card preview tooltip and symbol preview tooltip on sequence canvas', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9474
     * Description: AxoLabs alias is missing from library preset card preview tooltip and symbol preview tooltip on sequence canvas
     * Scenario:
     * 1. Open Macromolecules mode (clean canvas)
     * 2. Navigate to RNA tab - Presets section
     * 3. Hover mouse over any monomer that has AxoLabs alias (eg. A) and wait while preview tooltip appear
     * 4. Verify that AxoLabs alias is present on library preset card preview tooltip and symbol preview tooltip on sequence canvas
     * Version 3.15.0
     */

    await Library(page).openRNASection(RNASection.Presets);
    const presetA = Library(page).getMonomerLibraryCardLocator(Preset.A);
    expect(await Library(page).isMonomerExist(Preset.A)).toBeTruthy();

    await presetA.hover();
    await takeElementScreenshot(page, presetA, {
      padding: 16,
    });
  });

  test('Case 12 — Monomer structures or elements disappear when trying to expand/collapse monomers in Molecules Mode', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9123
     * Description: Monomer structures or elements disappear when trying to expand/collapse monomers in Molecules Mode
     * Scenario:
     * 1. Open Macromolecules mode (flex mode)
     * 2. Navigate to RNA tab - Presets section
     * 3. Add a RNA preset to the canvas
     * 4. Switch to Molecules mode
     * 5. Try to expand/collapse the monomers on the canvas
     * 6. Verify that monomer structures or elements do not disappear when trying to expand/collapse monomers in Molecules Mode
     * Version 3.15.0
     */

    await Library(page).openRNASection(RNASection.Presets);
    await Library(page).dragMonomerOnCanvas(Preset.A, {
      x: 0,
      y: 0,
      fromCenter: true,
    });
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
    const abbreviationA = getAbbreviationLocator(page, { name: 'A' }).first();
    await page.waitForTimeout(500);
    await ContextMenu(page, abbreviationA).click(
      MonomerOnMicroOption.ExpandMonomer,
    );
    const expandedAtom = getAtomLocator(page, {}).first();

    await takeEditorScreenshot(page);

    await ContextMenu(page, expandedAtom).click(
      MonomerOnMicroOption.CollapseMonomer,
    );

    await takeEditorScreenshot(page);
  });

  test('Case 13 — SYNC mode button is absent if sense/antisense chain pasted from clipboard', async ({
    SequenceCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9963
     * Bug: https://github.com/epam/ketcher/issues/9123
     * Description: SYNC mode button is absent if sense/antisense chain pasted from clipboard
     * Scenario:
     * 1. Go to Macro - Sequence mode (clean canvas)
     * 2. Paste from clipboard (e.g. press Ctrl+v) following helm HELM: RNA1{R(A)P.R(A)P.R(A)}|RNA2{R(U)P.R(U)P.R(U)}$RNA1,RNA2,8:pair-2:pair|RNA1,RNA2,5:pair-5:pair|RNA1,RNA2,2:pair-8:pair$$$V2.0
     * 3. Verify that SYNC mode button is present and enabled on the top right toolbar
     * Version 3.15.0
     */

    const helmMolecule =
      'RNA1{R(A)P.R(A)P.R(A)}|RNA2{R(U)P.R(U)P.R(U)}$RNA1,RNA2,8:pair-2:pair|RNA1,RNA2,5:pair-5:pair|RNA1,RNA2,2:pair-8:pair$$$V2.0';
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      helmMolecule,
    );
    const macroTopToolbar = MacromoleculesTopToolbar(page);
    const syncModeButton = macroTopToolbar.syncSequenceEditModeButton;

    await expect(syncModeButton).toBeVisible();
    await expect(syncModeButton).toBeEnabled();
  });

  test('Case 26 — Add Hotkeys in Macro Mode Similar to Micro Mode', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/4694
     * Description: Add Hotkeys in Macro Mode Similar to Micro Mode
     * Scenario:
     * 1. Go to Macro - Sequence mode (clean canvas)
     * 2. Paste from clipboard (e.g. press Ctrl+v) following helm HELM: RNA1{R(A)P.R(A)P.R(A)}|RNA2{R(U)P.R(U)P.R(U)}$RNA1,RNA2,8:pair-2:pair|RNA1,RNA2,5:pair-5:pair|RNA1,RNA2,2:pair-8:pair$$$V2.0
     * 3. Verify that 1 hotkey selects single bond tool
     * 4. Verify that Del hotkey erases operation when hovering on monomer
     * 5. Verify that Backspace hotkey erases operation when hovering on monomer
     * Version 3.15.0
     */
    const helmMolecule =
      'RNA1{R(A)P.R(A)P.R(A)}|RNA2{R(U)P.R(U)P.R(U)}$RNA1,RNA2,8:pair-2:pair|RNA1,RNA2,5:pair-5:pair|RNA1,RNA2,2:pair-8:pair$$$V2.0';

    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      helmMolecule,
    );
    // Test hotkey "1" to select single bond tool
    await page.keyboard.press('1');

    await takeEditorScreenshot(page);
    // Test Del hotkey erases when hovering on monomer
    const monomerA = getMonomerLocator(page, { monomerAlias: 'A' }).first();
    await monomerA.hover();
    await deleteByKeyboardOnCanvas(page);

    await takeEditorScreenshot(page);
    // Paste again for Backspace test
    await CommonTopLeftToolbar(page).clearCanvas();
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      helmMolecule,
    );
    // Test Backspace hotkey erases when hovering on monomer
    const monomerU = getMonomerLocator(page, { monomerAlias: 'U' }).first();
    await monomerU.hover();
    await keyboardPressOnCanvas(page, 'Backspace');

    await takeEditorScreenshot(page);
  });

  test('Case 27 — System shows molecular mass and molecular formula even if few chains on the canvas', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/7141
     * Description: System shows molecular mass and molecular formula even if few chains on the canvas
     * Scenario:
     * 1. Go to Macro - Sequence mode (clean canvas)
     * 2. Load from KET incorrect-mass-and-formula.ket file
     * 3. Open Calculate properties
     * 4. Verify that System doesn't show molecular mass and molecular formula
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Chromium-popup/Bugs/incorrect-mass-and-formula.ket',
    );

    await MacromoleculesTopToolbar(page).calculateProperties();

    const calculateVariablesPanel = CalculateVariablesPanel(page);
    await expect(calculateVariablesPanel.panel).toBeVisible();
    expect(await CalculateVariablesPanel(page).getMolecularMassValue()).toEqual(
      '-',
    );
    expect(await CalculateVariablesPanel(page).getMolecularFormula()).toEqual(
      '-',
    );

    await takeEditorScreenshot(page);
    await calculateVariablesPanel.closeWindow();
  });

  test('Case 28 — Add/Remove explicit hydrogens operation inside create monomer wizard causes exception: process is not defined', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/8818
     * Description: Add/Remove explicit hydrogens operation inside create monomer wizard causes exception: process is not defined
     * Scenario:
     * 1. Open Molecules canvas
     * 2. Paste followng molecule on the canvas: CCCP%91(N)(O)C.[*:1]%91 |$;;;;;;;_R1$|
     * 3. Select whole molecule and press Create a monomer button
     * 4. Press Add/Remove explicit hydrogens button three times
     * 5. Verify that no exception is being thrown, R1 leaving group removed but H atom remains
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      'CCCP%91(N)(O)C.[*:1]%91 |$;;;;;;;_R1$|',
    );

    await selectAllStructuresOnCanvas(page);
    await LeftToolbar(page).createMonomer();

    const indigoFunctionsToolbar = IndigoFunctionsToolbar(page);
    await indigoFunctionsToolbar.addRemoveExplicitHydrogens();
    await indigoFunctionsToolbar.addRemoveExplicitHydrogens();
    await indigoFunctionsToolbar.addRemoveExplicitHydrogens();
    await CommonLeftToolbar(page).handTool();
    await page.mouse.move(600, 200);
    await dragMouseTo(page, 450, 250);

    await takeEditorScreenshot(page, { maxDiffPixels: 200 });
    await CreateMonomerDialog(page).discard();
  });

  test('Case 29 — Bond to C10H20 superatom rendered wrong if loaded from CDXML', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/6851
     * Description: Bond to C10H20 superatom rendered wrong if loaded from CDXML
     * Scenario:
     * 1. Go to Molecules mode (clean canvas)
     * 2. Load from CDXML: multiple_external_connections.cdr
     * 3. Verify that the bond to C10H20 superatom is rendered correctly
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'CDXML/Chromium-popup/Bugs/multiple_external_connections.cdr.CDXML',
    );

    await takeEditorScreenshot(page, { maxDiffPixels: 100 });
  });

  test('Case 30 — When pressing the “Enter” key, the “Save Structure” and “Open Structure” windows open in all modes', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/4674
     * Description: When pressing the “Enter” key, the “Save Structure” and “Open Structure” windows open in all modes
     * Scenario:
     * 1. Switch to the Macro mode
     * 2. Click on the “Save as” button and close the “Save Structure” window
     * 3. Press the “Enter” key
     * 4. Verify that when pressing the “Enter” key, the “Save Structure” window does not open
     * 5. Switch to the Snake mode
     * 6. Click on the “Open” button and close the “Open Structure” window
     * 7. Press the “Enter” key
     * 8. Verify that when pressing the “Enter” key, the “Open Structure” window does not open
     * Version 3.15.0
     */
    const saveStructureDialog = SaveStructureDialog(page);
    const openStructureDialog = OpenStructureDialog(page);
    const topLeftToolbar = CommonTopLeftToolbar(page);

    await topLeftToolbar.saveFile();
    await saveStructureDialog.closeWindowButton.click();
    await page.keyboard.press('Enter');

    await expect(saveStructureDialog.window).toBeHidden();

    await MacromoleculesTopToolbar(page).selectLayoutModeTool(LayoutMode.Snake);
    await topLeftToolbar.openFile();
    await openStructureDialog.closeWindow();
    await page.keyboard.press('Enter');

    await expect(openStructureDialog.window).toBeHidden();
  });

  test('Case 31 — Update SDF and KET format to include information about preset phosphate position', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/Indigo/issues/3526
     * Description: Update SDF and KET format to include information about preset phosphate position
     *
     * Scenario:
     * 1. Go to Molecules canvas (clean canvas)
     * 2. Paste a simple molecule on the canvas
     * 3. Open Create Monomer wizard and select Nucleotide Preset type
     * 4. Set name and configure Base, Sugar, and Phosphate components
     * 5. Set Phosphate position to 5' (5-prime end)
     * 6. Submit the preset
     * 7. Switch to Macromolecules mode
     * 8. Verify the nucleotide preset with 5' phosphate position appears in the library
     * 9. Add the preset to canvas and verify it renders with phosphate on the correct (5') end
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

    await selectAllStructuresOnCanvas(page);
    await LeftToolbar(page).createMonomer();
    const dialog = CreateMonomerDialog(page);
    const presetSection = NucleotidePresetSection(page);
    await dialog.selectType(MonomerType.NucleotidePreset);
    await presetSection.setName('preset19');

    await presetSection.setupBase({
      atomIds: [0, 1],
      bondIds: [0],
      code: 'B19',
      naturalAnalogue: NucleotideNaturalAnalogue.A,
    });

    await presetSection.setupSugar({
      atomIds: [2, 3],
      bondIds: [2],
      code: 'S19',
    });

    await presetSection.setupPhosphate({
      atomIds: [4, 5],
      bondIds: [4],
      code: 'Ph19',
    });
    await presetSection.setPhosphatePosition('5');
    await dialog.submit();

    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await Library(page).openRNASection(RNASection.Presets);
    await Library(page).setSearchValue('preset19');

    const presetCard = page.getByText('preset19').first();
    await expect(presetCard).toBeVisible();

    await Library(page).dragMonomerOnCanvas(
      {
        alias: 'preset19',
        testId: 'preset19_B19_S19_Ph19',
      } as any,
      { x: 0, y: 0, fromCenter: true },
    );

    await takeEditorScreenshot(page);
  });

  test('Case 32 — Bond length become wrong after Arrange as a Ring option applied', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/Indigo/issues/3449
     * Description: Bond length become wrong after Arrange as a Ring option applied
     * Scenario:
     * 1. Open Macromolecules mode - Flex canvas (clean canvas)
     * 2. Load following HELM: PEPTIDE1{C.C.C.C.C.C.C.C.C.C.C.C.C}$PEPTIDE1,PEPTIDE1,5:R3-8:R3$$$V2.0
     * 3. Select ring and right tail of the chain
     * 4. Call context menu and click Arrange as a Ring option
     * 5. Verify that system layout monomer in the ring is as expected, distance (e.g. bond length) between monomer has the same standard length
     * Version 3.15.0
     */
    await pageReload(page);
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'PEPTIDE1{C.C.C.C.C.C.C.C.C.E.C.C.C}$PEPTIDE1,PEPTIDE1,5:R3-8:R3$$$V2.0',
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await CommonTopRightToolbar(page).selectZoomOutTool(3);
    await page.mouse.move(370, 150);
    await dragMouseTo(page, 800, 500);
    await MacromoleculesTopToolbar(page).arrangeAsARing(1000);
    await CommonLeftToolbar(page).handTool();
    await page.mouse.move(370, 150);
    await dragMouseTo(page, 500, 150);

    await takeElementScreenshot(
      page,
      getMonomerLocator(page, { monomerAlias: 'E' }),
      {
        padding: 200,
      },
    );
  });

  test('Case 17 — System removes bond between monomers when user removes abbreviation on molecules canvas', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9962
     * Bug: https://github.com/epam/ketcher/issues/9143
     * Description: System removes bond between monomers if user removes abbreviation from them on molecules canvas
     *
     * Scenario:
     * 1. Go to Macromolecules mode (Flex mode)
     * 2. Load from HELM two phosphate connected to each other: RNA1{p}|RNA2{p}$RNA1,RNA2,1:R2-1:R1$$$V2.0
     * 3. Switch to Molecules canvas
     * 4. Right-click on the first monomer abbreviation and select "Remove Grouping"
     * 5. Verify that the bond between the two monomers is NOT removed after removing the abbreviation
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{p}|RNA2{p}$RNA1,RNA2,1:R2-1:R1$$$V2.0',
    );
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();

    const firstAbbrev = getAbbreviationLocator(page, { name: 'P' }).first();
    await selectAllStructuresOnCanvas(page);
    await ContextMenu(page, firstAbbrev).click(
      MonomerOnMicroOption.ExpandMonomers,
    );
    await clickInTheMiddleOfTheCanvas(page);
    await CommonLeftToolbar(page).erase({ timeout: 0 });
    await getAtomLocator(page, { atomId: 0 }).click({
      position: { x: 0, y: 10 },
      force: true,
    });
    await EditAbbreviationDialog(page).removeAbbreviation();

    await getAtomLocator(page, { atomId: 5 }).click({
      position: { x: -10, y: 0 },
      force: true,
    });
    await EditAbbreviationDialog(page).removeAbbreviation();

    await IndigoFunctionsToolbar(page).layout();
    await takeElementScreenshot(page, getAtomLocator(page, { atomId: 0 }), {
      padding: 100,
    });
  });

  test('Case 18 — The magnet angle is too large; drawing arrows at angles close to n*90 degrees is not possible', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9962
     * Bug: https://github.com/epam/ketcher/issues/5568
     * Description: The "magnet angle" is too large; drawing arrows ±15° of n·90° is impossible;
     *              forbidding one third of possible angles is too much. The snapping angle should be reduced.
     *
     * Scenario:
     * 1. Go to Molecules mode (clean canvas)
     * 2. Select the Arrow tool
     * 3. Draw an arrow at approximately 10° angle (close to 0° which is n*90°)
     *    - this used to snap aggressively and prevent drawing near-horizontal arrows
     * 4. Verify the arrow is drawn (canvas is not empty) without crashing
     * 5. Visual verification of the drawn arrow
     *
     * Version 3.15.0
     */
    await LeftToolbar(page).selectArrowTool(ArrowTool.ArrowOpenAngle);

    const startX = 300;
    const startY = 400;
    const endX = 500;
    const endY = 380;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(endX, endY);
    await page.mouse.up();

    await takeElementScreenshot(page, getArrowLocator(page, { arrowId: 1 }), {
      padding: 100,
    });
  });

  test('Case 33 — System ignores Implicit H count value in export to SVG/PNG', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/Indigo/issues/3353
     * Description: System ignores Implicit H count value in export to SVG/PNG
     * Scenario:
     * 1. Go to Periodic Table, choose Na (sodium), add it to the main screen
     * 2. Note it is displayed as NaH
     * 3. Right-click it, choose "Edit", in "Atom Properties", under "Query specific" label, set "Implicit H count" to 0.
     * 4. After Apply button is pressed, molecule become shown as Na (no hydrogen, as expected)
     * 5. Save as SVG
     * 6. Verify that the image is saved as shown in the editor
     * Version 3.15.0
     */
    await selectElementFromPeriodicTable(page, PeriodicTableElement.Na);
    await clickInTheMiddleOfTheCanvas(page);

    const sodiumAtom = getAtomLocator(page, { atomLabel: 'Na' }).first();
    await expect(sodiumAtom).toBeVisible();
    await ContextMenu(page, sodiumAtom).click(MicroAtomOption.Edit);
    await expect(AtomPropertiesDialog(page).window).toBeVisible();
    await AtomPropertiesDialog(page).setOptions({
      QuerySpecificProperties: {
        ImplicitHCount: ImplicitHCount.One,
      },
    });

    await verifySMARTSExport(page, '[Na;h1]');
    await takeEditorScreenshot(page, { maxDiffPixels: 100 });
    await verifyPNGExport(page);
    await verifySVGExport(page);
  });

  test('Case 34 — If the selected group is forming an n-agon with 12 or more than 12 points, the bases should be located inside of the circular structure', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/Indigo/issues/3308
     * Description: If the selected group is forming an n-agon with 12 or more than 12 points, the bases should be located inside of the circular structure
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load from HELM: RNA1{r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A)}$RNA1,RNA1,1:R1-23:R2$$$V2.0
     * 3. Open context menu and click Create cyclic structure option.
     * 4. Verify that system locates bases inside of the circular structure and the bond length between the base and the sugar should be 75% of the standard bond length
     * Version 3.15.0
     */
    await CommonTopLeftToolbar(page).clearCanvas();
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A).r(A)}$RNA1,RNA1,1:R1-23:R2$$$V2.0',
    );

    await CommonTopRightToolbar(page).selectZoomOutTool(3);
    await shiftCanvas(page, 100, 0);
    await moveMouseAway(page);
    await selectAllStructuresOnCanvas(page);

    const sugar = getMonomerLocator(page, {
      monomerAlias: 'R',
    }).nth(5);

    await ContextMenu(page, sugar).click(MonomerOption.ArrangeAsARing);

    await takeEditorScreenshot(page, { maxDiffPixels: 200 });
  });

  test('Case 35 — If the selected group is forming an n-agon with 6 or more than 6 points, then the bases should be located inside of the circular structure', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/Indigo/issues/3307
     * Description: If the selected group is forming an n-agon with 6 or more than 6 points, then the bases should be located inside of the circular structure
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load from HELM: RNA1{r(A).r(A).r(A).r(A).r(A).r(A).r(A)}$RNA1,RNA1,1:R1-13:R2$$$V2.0
     * 3. Open context menu and click Create cyclic structure option
     * 4. Verify that system locates bases outside of the circular structure
     * Version 3.15.0
     */
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{r(A).r(A).r(A).r(A).r(A).r(A).r(A)}$RNA1,RNA1,1:R1-13:R2$$$V2.0',
    );

    await CommonTopRightToolbar(page).selectZoomOutTool(3);
    await shiftCanvas(page, 100, 0);
    await selectAllStructuresOnCanvas(page);

    const sugar = getMonomerLocator(page, {
      monomerAlias: 'R',
    }).nth(5);

    await ContextMenu(page, sugar).click(MonomerOption.ArrangeAsARing);

    await takeEditorScreenshot(page, { maxDiffPixels: 200 });
  });

  test('Case 36 — The "center" of the n-agon should be positioned to the right of the fixed monomer', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/3305
     * Description: System shows molecular mass and molecular formula even if few chains on the canvas
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load from KET as New project: Center of cycle should be from the right of first monomer in KET.ket
     * 3. Select structure
     * 4. Use Create cyclic structure option
     * 5. Verify that the "center" of the quadrangle positioned to the right of the fixed C amino acid monomer
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Chromium-popup/Bugs/Center.of.cycle.should.be.from.the.right.of.first.monomer.in.KET.ket',
    );
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    const canvas = await getVisibleCanvas(page);
    const canvasBox = await canvas.boundingBox();
    if (!canvasBox) {
      throw new Error('Unable to determine canvas bounds');
    }

    const padding = 10;
    await page.mouse.move(canvasBox.x + padding, canvasBox.y + padding);
    await dragMouseTo(
      page,
      canvasBox.x + canvasBox.width - padding,
      canvasBox.y + canvasBox.height - padding,
    );
    await MacromoleculesTopToolbar(page).arrangeAsARing(1000);

    await takeElementScreenshot(
      page,
      getMonomerLocator(page, { monomerAlias: 'E' }),
      {
        padding: 100,
      },
    );
  });

  test('Case 37 — Fixed monomer of cycle on layout should be top left monomer', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/3304
     * Description: Fixed monomer of cycle on layout should be top left monomer
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load from KET as New project: Center of cycle should be from the right of first monomer in KET.ket
     * 3. Select structure
     * 4. Use Create cyclic structure option
     * 5. Verify that System uses A amino acid as fixed monomer
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Chromium-popup/Bugs/Center.of.cycle.should.be.from.the.right.of.first.monomer.in.KET.ket',
    );

    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );

    const canvas = await getVisibleCanvas(page);
    const canvasBox = await canvas.boundingBox();
    if (!canvasBox) {
      throw new Error('Unable to determine canvas bounds');
    }

    const padding = 10;
    await page.mouse.move(canvasBox.x + padding, canvasBox.y + padding);
    await dragMouseTo(
      page,
      canvasBox.x + canvasBox.width - padding,
      canvasBox.y + canvasBox.height - padding,
    );
    await MacromoleculesTopToolbar(page).arrangeAsARing();

    await takeElementScreenshot(
      page,
      getMonomerLocator(page, { monomerAlias: 'E' }),
      {
        padding: 100,
      },
    );
  });

  test('Case 38 — Sequential application of “Create cyclic structure” to different segments of one chain leads to overlapping and distorted topology', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9965
     * Bug: https://github.com/epam/ketcher/issues/3329
     * Description: Sequential application of “Create cyclic structure” to different segments of one chain leads to overlapping and distorted topology
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Open chain. ketcher (46).zip
     * 3. Select a small fragment of this chain.
     * 4. Create cyclic structure
     * 5. Select another segment of the same chain (not previously closed).
     * 6. Again choose Create cyclic structure.
     * 7. Observe that the new layout overlaps previous parts, bonds cross between cycles, and geometry is broken.
     * 8. The “Create cyclic structure” operation should only affect one continuous, non-overlapping fragment at a time.
     *    The rest of the structure must remain unchanged.
     *    No new cross-bonds or overlaps should appear between previously cycled and non-cycled segments.
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Chromium-popup/Bugs/ketcher (46).ket',
    );

    await CommonTopRightToolbar(page).selectZoomOutTool(5);
    await shiftCanvas(page, 150, 50);
    await selectAreaAndArrangeAsRing(page, {
      startX: 0.05,
      endX: 0.25,
      startY: 0.2,
      endY: 0.8,
    });
    await selectAreaAndArrangeAsRing(page, {
      startX: 0.32,
      endX: 0.5,
      startY: 0.2,
      endY: 0.8,
    });
    await shiftCanvas(page, -150, 0);
    await selectAreaAndArrangeAsRing(page, {
      startX: 0.25,
      endX: 0.45,
      startY: 0.2,
      endY: 0.8,
    });
    await selectAreaAndArrangeAsRing(page, {
      startX: 0.53,
      endX: 0.7,
      startY: 0.2,
      endY: 0.8,
    });

    await takeEditorScreenshot(page);
  });

  test('Case 39 — System provides invalid SDF content (missing semicolon) on monomer creation', async ({
    MoleculesCanvas: _,
  }) => {
    /*
      * Test task: https://github.com/epam/ketcher/issues/9965
      * Bug: https://github.com/epam/ketcher/issues/3301
      * Description: System provides invalid SDF content (missing semicolon)
      * on monomer creation
      *
      * Scenario:
      // * 1. Open Molecules mode with a clean canvas
      * 2. Load a structure with R1 and R2 attachment points
      * 3. Subscribe to the libraryUpdate event
      * 4. Create an amino-acid monomer with three modification types
      * 5. Verify that the emitted SDF contains the trailing semicolon
      * 6. Verify the complete emitted SDF
      *
      * Version 3.15.0
      */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[*:1]CC%91.[*:2]%91 |$_R1;;;_R2$|',
    );
    await selectAllStructuresOnCanvas(page);

    const libraryUpdatePromise = page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          window.ketcher.editor.subscribe('libraryUpdate', (sdf?: string) => {
            resolve(sdf ?? '');
          });
        }),
    );
    await LeftToolbar(page).createMonomer();

    const dialog = CreateMonomerDialog(page);
    await dialog.selectType(MonomerType.AminoAcid);
    await dialog.setCode('_a5');
    await dialog.setName('_a5');
    await dialog.selectNaturalAnalogue(AminoAcidNaturalAnalogue.A);

    await dialog.setModificationType({
      dropdown: ModificationTypeDropdown.First,
      customModification: 'a11',
    });
    await dialog.setModificationType({
      dropdown: ModificationTypeDropdown.Second,
      customModification: 'a22',
    });
    await dialog.setModificationType({
      dropdown: ModificationTypeDropdown.Third,
      customModification: 'a33',
    });
    await dialog.setHELMAlias('HELM_ALIAS_HERE5');
    await dialog.submit({ ignoreWarning: true });

    const sdf = await libraryUpdatePromise;

    expect(sdf).toContain('>  <modificationTypes>\na11;a22;a33;\n');
  });

  test('Case 26 — Monomer layout inside r-group box become corrupted if user grabs and moves bond between monomers', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/7021
     * Description: Monomer layout inside r-group box become corrupted if user grabs and moves bond between monomers
     *
     * Scenario:
     * 1. Go to Macro - Flex mode (clean canvas)
     * 2. Load from HELM: PEPTIDE1{A.C}$$$$V2.0
     * 3. Go to Molecules mode
     * 4. Select all structure, grab its bond and move it aside
     * 5. Expand all monomers
     * 6. Verify that monomer layout inside r-group box remains correct
     *
     * Version 3.15.0
     */
    // The preceding Molecules test leaves its structure on the canvas
    await CommonTopLeftToolbar(page).clearCanvas();
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'PEPTIDE1{A.C}$$$$V2.0',
    );
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
    await CommonLeftToolbar(page).areaSelectionTool(
      SelectionToolType.Rectangle,
    );
    await selectAllStructuresOnCanvas(page);
    const abbreviationA = getAbbreviationLocator(page, { name: 'A' }).first();
    await expect(abbreviationA).toBeVisible();
    const bondBetweenMonomers = getBondLocator(page, {
      fromSGroupId: 0,
      toSGroupId: 1,
    });
    await expect(bondBetweenMonomers).toHaveCount(1);
    await bondBetweenMonomers.hover({ force: true });
    await dragMouseTo(page, 650, 450);

    await ContextMenu(page, abbreviationA).click(
      MonomerOnMicroOption.ExpandMonomers,
    );
    await expect(getAbbreviationLocator(page, { name: 'A' })).toHaveCount(0);
    await takeEditorScreenshot(page);
  });

  test('Case 27 — Unable to paste using Ctrl+V chain from clipboard after clear canvas action', async ({
    SequenceCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/6476
     * Description: Unable to paste using Ctrl+V chain from clipboard after clear canvas action
     *
     * Scenario:
     * 1. Go to Macro - Sequence mode (clean canvas)
     * 2. Load from HELM: RNA1{R(U)P.R(U)}|RNA2{R(A)P.R(A)}$RNA2,RNA1,5:pair-2:pair$$$V2.0
     * 3. Right-click on A symbol and select "Edit sequence"
     * 4. Press Clear Canvas button
     * 5. Paste the same HELM using Ctrl+V
     * 6. Verify that no errors appear and structure is pasted
     *
     * Version 3.15.0
     */
    const helm =
      'RNA1{R(U)P.R(U)}|RNA2{R(A)P.R(A)}$RNA2,RNA1,5:pair-2:pair$$$V2.0';
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      helm,
    );
    const symbolA = getSymbolLocator(page, { symbolAlias: 'A' }).first();
    await ContextMenu(page, symbolA).click(SequenceSymbolOption.EditSequence);
    await CommonTopLeftToolbar(page).clearCanvas();
    await copyContentToClipboard(page, helm);
    await pasteFromClipboardToCanvasByKeyboard(page);

    await expect(
      getSymbolLocator(page, { symbolAlias: 'A' }).first(),
    ).toBeVisible();
    await expect(ErrorMessageDialog(page).window).not.toBeVisible();
  });

  test('Case 28 — Update the hint for preset components defining in the monomer creation wizard', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/9542
     * Description: Update the hint for preset components defining in the monomer creation wizard
     *
     * Scenario:
     * 1. Go to Molecules mode, load CCCCCC
     * 2. Open Monomer Creation Wizard and select Nucleotide (preset) type
     * 3. Open Base, Sugar and Phosphate tabs one by one
     * 4. Verify hints: "Select all atoms that form the base.", "...the sugar.", "...the phosphate."
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');
    await LeftToolbar(page).createMonomer();
    await CreateMonomerDialog(page).selectType(MonomerType.NucleotidePreset);
    const presetSection = NucleotidePresetSection(page);

    await presetSection.openTab(NucleotidePresetTab.Base);
    await expect(presetSection.baseTab.componentHint).toHaveText(
      'Select all atoms that form the base.',
    );
    await presetSection.openTab(NucleotidePresetTab.Sugar);
    await expect(presetSection.sugarTab.componentHint).toHaveText(
      'Select all atoms that form the sugar.',
    );
    await presetSection.openTab(NucleotidePresetTab.Phosphate);
    await expect(presetSection.phosphateTab.componentHint).toHaveText(
      'Select all atoms that form the phosphate.',
    );
    await CreateMonomerDialog(page).discard();
  });

  test('Case 29 — Scrollbar appears unnecessarily in Create Monomer attributes panel after selecting Type', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/8402
     * Description: Scrollbar appears unnecessarily in "Create Monomer" attributes panel after selecting Type, and disappears when expanding Aliases
     *
     * Scenario:
     * 1. Load a structure and open Create Monomer wizard
     * 2. Select Amino acid type
     * 3. Verify that no vertical scrollbar appears in the Attributes panel
     * 4. Expand the Aliases section
     * 5. Verify that the Attributes panel layout stays consistent (no scrollbar)
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await selectAllStructuresOnCanvas(page);
    await LeftToolbar(page).createMonomer();
    const dialog = CreateMonomerDialog(page);
    await dialog.selectType(MonomerType.AminoAcid);
    await takeElementScreenshot(page, dialog.window);

    await dialog.expandAliasesSection();
    await expect(dialog.aliasesSection.helmAliasEditbox).toBeVisible();
    await takeElementScreenshot(page, dialog.window);
    await dialog.discard();
  });

  test('Case 30 — The "File format" drop-down does not open in the "Save Structure" window in the full-screen mode', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/4248
     * Description: The "File format" drop-down does not open in the "Save Structure" window in the full-screen mode
     *
     * Scenario:
     * 1. Launch Ketcher and draw any structure
     * 2. Click on the "Fullscreen mode" button
     * 3. Click on the "Save as" button
     * 4. Select any file format in the "File format" drop-down
     * 5. Verify that the format is selected and the preview is shown
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await CommonTopRightToolbar(page).fullScreen();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement !== null))
      .toBe(true);
    await CommonTopLeftToolbar(page).saveFile();
    const saveDialog = SaveStructureDialog(page);
    await saveDialog.chooseFileFormat(MoleculesFileFormatType.MDLMolfileV3000);

    // Soft assertion keeps the teardown below running, so the shared page leaves fullscreen
    await expect.soft(saveDialog.saveStructureTextarea).toContainText('V3000');
    await saveDialog.cancel();
    await CommonTopRightToolbar(page).fullScreen();
  });

  test('Case 31 — HELM (and IDT) alias collision should cause error in console', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/8394
     * Description: HELM (and IDT) alias collision should cause error in console
     *
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load sugar Sugar2 with HELM alias Sugar1_HELM through ketcher.updateMonomersLibrary
     * 3. Load sugar Sugar3 with the same HELM alias
     * 4. Verify that error with the monomer name is thrown/logged for the second sugar
     *
     * Version 3.15.0
     */
    const buildSugar = (name: string) =>
      `\n  -INDIGO-10092512212D\n\n  0  0  0  0  0  0  0  0  0  0  0 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 1 0 0 0 0\nM  V30 BEGIN ATOM\nM  V30 1 ${name} 10.4962 -10.55 0.0 0 CLASS=SUGAR SEQID=1\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 END BOND\nM  V30 END CTAB\nM  V30 BEGIN TEMPLATE\nM  V30 TEMPLATE 1 SUGAR/${name}/${name} NATREPLACE=SUGAR/R\nM  V30 BEGIN CTAB\nM  V30 COUNTS 14 13 4 0 0\nM  V30 BEGIN ATOM\nM  V30 1 H -5.196 0.75 0.0 0\nM  V30 2 C -4.33 0.25 0.0 0\nM  V30 3 C -3.464 0.75 0.0 0\nM  V30 4 C -2.598 0.25 0.0 0\nM  V30 5 C -1.732 0.75 0.0 0\nM  V30 6 C -0.866 0.25 0.0 0\nM  V30 7 C 0.0 0.75 0.0 0\nM  V30 8 C 0.866 0.25 0.0 0\nM  V30 9 C 1.732 0.75 0.0 0\nM  V30 10 C 2.598 0.25 0.0 0\nM  V30 11 C 3.464 0.75 0.0 0\nM  V30 12 C 4.33 0.25 0.0 0\nM  V30 13 H 5.196 0.75 0.0 0\nM  V30 14 H -4.33 -0.75 0.0 0\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 1 1 1 2\nM  V30 2 1 2 3\nM  V30 3 1 3 4\nM  V30 4 1 4 5\nM  V30 5 1 5 6\nM  V30 6 1 6 7\nM  V30 7 1 7 8\nM  V30 8 1 8 9\nM  V30 9 1 9 10\nM  V30 10 1 10 11\nM  V30 11 1 11 12\nM  V30 12 1 12 13\nM  V30 13 1 2 14\nM  V30 END BOND\nM  V30 BEGIN SGROUP\nM  V30 1 SUP 1 ATOMS=(1 1) XBONDS=(1 1) BRKXYZ=(9 0.433000 -0.250000 0.000000-\nM  V30  0.000000 0.000000 0.000000 0.000000 0.000000 0.000000) LABEL=H CLASS=-\nM  V30 LGRP\nM  V30 2 SUP 2 ATOMS=(1 13) XBONDS=(1 12) BRKXYZ=(9 -0.433000 -0.250000 0.000-\nM  V30 000 0.000000 0.000000 0.000000 0.000000 0.000000 0.000000) LABEL=H CLA-\nM  V30 SS=LGRP\nM  V30 3 SUP 3 ATOMS=(1 14) XBONDS=(1 13) BRKXYZ=(9 0.000000 0.500000 0.00000-\nM  V30 0 0.000000 0.000000 0.000000 0.000000 0.000000 0.000000) LABEL=H CLASS-\nM  V30 =LGRP\nM  V30 4 SUP 4 ATOMS=(11 2 3 4 5 6 7 8 9 10 11 12) XBONDS=(3 1 13 12) BRKXYZ=-\nM  V30 (9 -0.433000 0.250000 0.000000 0.000000 -0.500000 0.000000 0.000000 0.-\nM  V30 000000 0.000000) BRKXYZ=(9 0.433000 0.250000 0.000000 0.000000 0.00000-\nM  V30 0 0.000000 0.000000 0.000000 0.000000) LABEL=${name} CLASS=SUGAR SAP=(3-\nM  V30  2 1 Al) SAP=(3 12 13 Br) SAP=(3 2 14 Cx) NATREPLACE=SUGAR/R\nM  V30 END SGROUP\nM  V30 END CTAB\nM  V30 END TEMPLATE\nM  END\n>  <type>\nmonomerTemplate\n\n>  <aliasHELM>\nSugar1_HELM\n\n$$$$\n`;

    const firstUpdate = await updateMonomersLibraryAndGetLoggedErrors(
      page,
      buildSugar('Sugar2'),
    );
    expect(firstUpdate.error).toBeNull();
    expect(firstUpdate.loggedErrors).toBe('');

    const { error, loggedErrors } =
      await updateMonomersLibraryAndGetLoggedErrors(page, buildSugar('Sugar3'));

    expect(error).toBeNull();
    expect(loggedErrors).toContain('Sugar3: Alias collision detected');
    expect(await Library(page).isMonomerExist(Sugar.Sugar2)).toBe(true);
    expect(await Library(page).isMonomerExist(Sugar.Sugar3)).toBe(false);
  });

  test('Case 32 — Nucleotide presets: Unable to create preset after adding and removing simple extensions – console error', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/9455
     * Description: Nucleotide presets: Unable to create preset after adding and removing simple extensions – console error
     *
     * Scenario:
     * 1. Open from file in the Molecules mode: KET/Chromium-popup/Bugs/ketcher-3.15.0-bugs/nucleotide-preset.ket
     * 2. Open Monomer Creation Wizard and select Nucleotide (preset)
     * 3. Define preset components (base, sugar, phosphate)
     * 4. Extend the Base by adding a short side chain and confirm it is part of the structure
     * 5. Delete the added atom (undo)
     * 6. Attempt to save the preset
     * 7. Verify that the preset saves successfully and there are no console errors
     *
     * Version 3.15.0
     */
    await openFileAndAddToCanvasAsNewProject(
      page,
      'KET/Chromium-popup/Bugs/ketcher-3.15.0-bugs/nucleotide-preset.ket',
    );
    await LeftToolbar(page).createMonomer();

    const dialog = CreateMonomerDialog(page);
    const presetSection = NucleotidePresetSection(page);
    await dialog.selectType(MonomerType.NucleotidePreset);
    await presetSection.setName('extensionPreset');

    await presetSection.setupBase({
      atomIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      bondIds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    });
    await presetSection.setupSugar({
      atomIds: [0, 11, 12, 13, 14, 16, 17, 18, 19],
      bondIds: [11, 12, 13, 14, 15, 18, 19, 20, 21],
    });
    await presetSection.setupPhosphate({
      atomIds: [15, 20, 21, 22, 23],
      bondIds: [22, 23, 24, 25],
    });

    const pageErrors = collectPageErrors(page);

    // Extend the Base: a bond drawn from a base atom adds a new carbon (atom 24)
    await CommonLeftToolbar(page).bondTool(MicroBondTool.Single);
    await getAtomLocator(page, { atomId: 8 }).click({ force: true });
    const addedAtom = getAtomLocator(page, { atomId: 24 });
    await expect(addedAtom).toBeVisible();

    await undoByKeyboard(page);
    await expect(addedAtom).toHaveCount(0);

    await dialog.submit();
    await expect(dialog.window).not.toBeVisible();
    pageErrors.stop();
    expect(pageErrors.errors).toEqual([]);
  });

  test('Case 33 — Aromatic bond is mirrored if used as inside one on Macro canvas', async ({
    MoleculesCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/6239
     * Description: Aromatic bond is mirrored if used as inside one on Macro canvas
     *
     * Scenario:
     * 1. Go to Molecules mode
     * 2. Load from Extended SMILES: [#6]1-[#6]=[#6]-[#6]2-[#6]=[#6]-[#6]=[#6]-[#6]:2-[#6]=1
     * 3. Go to Macro mode - Flex
     * 4. Verify that the aromatic bond looks the same as on Molecules mode
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      '[#6]1-[#6]=[#6]-[#6]2-[#6]=[#6]-[#6]=[#6]-[#6]:2-[#6]=1',
    );
    // Screenshots are anchored to the structure, because the canvas scroll offset differs between modes
    const aromaticBond = getBondLocator(page, {
      bondType: MicroBondType.Aromatic,
    });
    await expect(aromaticBond).toHaveCount(1);
    await takeElementScreenshot(page, getAtomLocator(page, {}).first(), {
      padding: 150,
    });

    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await expect(aromaticBond).toHaveCount(1);
    await takeElementScreenshot(page, getAtomLocator(page, {}).first(), {
      padding: 150,
    });
    await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
  });

  test('Case 34 — In View mode, in the "selected+hover" state, a green color does not become darker', async ({
    SequenceCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/5198
     * Description: In View mode, in the "selected+hover" state, a green color does not become darker
     *
     * Scenario:
     * 1. Switch to the Macro mode - Sequence
     * 2. Enter any letters (load RNA via HELM)
     * 3. Click on an empty place on the canvas
     * 4. Select any letter, move the cursor away and hover over the selected letter again
     * 5. Verify that the green color becomes darker
     *
     * Version 3.15.0
     */
    // The preceding Molecules test leaves its structure on the canvas, and adding HELM
    // to a sequence canvas that holds a small molecule fails with a convert error
    await CommonTopLeftToolbar(page).clearCanvas();
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{R(A)P.R(C)P.R(G)P}$$$$V2.0',
    );
    await clickOnCanvas(page, 100, 100);
    const symbolC = getSymbolLocator(page, { symbolAlias: 'C' }).first();
    await symbolC.click();
    await page.mouse.move(100, 100);
    await symbolC.hover();
    await takeElementScreenshot(page, symbolC, { padding: 50 });
  });

  test('Case 35 — It is impossible to cut a structure from a canvas using Ctrl+X', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/4675
     * Description: It is impossible to cut a structure from a canvas using Ctrl+X
     *
     * Scenario:
     * 1. Switch to the Macro mode
     * 2. Add any nucleotide on the canvas
     * 3. Select this nucleotide and press Ctrl+X
     * 4. Verify that the nucleotide is removed from the canvas
     * 5. Press Ctrl+V and verify that the nucleotide is pasted back
     *
     * Version 3.15.0
     */
    await pasteFromClipboardAndAddToMacromoleculesCanvas(
      page,
      MacroFileType.HELM,
      'RNA1{R(A)P}$$$$V2.0',
    );
    await selectAllStructuresOnCanvas(page);
    await cutFromCanvasToClipboardByKeyboard(page);
    await expect(getMonomerLocator(page, { monomerAlias: 'A' })).toHaveCount(0);

    await pasteFromClipboardToCanvasByKeyboard(page);
    // The pasted structure follows the cursor until it is placed with a click
    await clickOnCanvas(page, 400, 300);
    await expect(
      getMonomerLocator(page, { monomerAlias: 'A' }).first(),
    ).toBeVisible();
  });

  test('Case 36 — Correct the LGA of meK and meE amino-acids', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/9617
     * Description: Correct the LGA of meK and meE amino-acids
     *
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Add meK and meE from the library to the canvas
     * 3. Export the canvas to KET
     * 4. Verify that the R1 leaving group atom of each monomer template is hydrogen (not a methyl carbon)
     *
     * Version 3.15.0
     */
    await Library(page).switchToPeptidesTab();
    await Library(page).clickMonomerAutochain(Peptide.meK);
    await Library(page).clickMonomerAutochain(Peptide.meE);
    await expect(getMonomerLocator(page, Peptide.meK)).toBeVisible();
    await expect(getMonomerLocator(page, Peptide.meE)).toBeVisible();

    const ket = JSON.parse(await getKet(page));
    for (const monomer of [Peptide.meK, Peptide.meE]) {
      const template = ket[`monomerTemplate-${monomer.testId}`];
      const r1 = template.attachmentPoints.find(
        (attachmentPoint: { type: string }) => attachmentPoint.type === 'left',
      );
      const leavingGroupLabels = r1.leavingGroup.atoms.map(
        (atomIndex: number) => template.atoms[atomIndex].label,
      );
      expect(leavingGroupLabels, `${monomer.alias} R1 leaving group`).toEqual([
        'H',
      ]);
    }
  });

  test('Case 37 — System allow to load monomers with invalid HELM aliases', async ({
    FlexCanvas: _,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/9964
     * Bug: https://github.com/epam/ketcher/issues/8142
     * Description: System allow to load monomers with invalid HELM aliases
     *
     * Scenario:
     * 1. Open Macromolecules - Flex mode (clean canvas)
     * 2. Load _Peptide1 with an invalid HELM alias through ketcher.updateMonomersLibrary
     * 3. Verify that an error about the invalid HELM alias is reported
     * 4. Verify that the monomer does not appear in the library
     *
     * Version 3.15.0
     */
    const sdf =
      '\n  -INDIGO-10092516592D\n\n  0  0  0  0  0  0  0  0  0  0  0 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 1 0 0 0 0\nM  V30 BEGIN ATOM\nM  V30 1 _Peptide1 10.0194 -9.20822 0.0 0 CLASS=AA SEQID=1\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 END BOND\nM  V30 END CTAB\nM  V30 BEGIN TEMPLATE\nM  V30 TEMPLATE 1 AA/_Peptide1/_Peptide1/ NATREPLACE=AA/A\nM  V30 BEGIN CTAB\nM  V30 COUNTS 9 8 3 0 0\nM  V30 BEGIN ATOM\nM  V30 1 H -2.394 0.508 0.0 0\nM  V30 2 C -1.528 0.008 0.0 0\nM  V30 3 C -0.662 0.508 0.0 0\nM  V30 4 C 0.204 0.008 0.0 0\nM  V30 5 C -1.528 -0.992 0.0 0\nM  V30 6 C -0.662 -1.492 0.0 0\nM  V30 7 C 1.17 0.267 0.0 0\nM  V30 8 C 1.428 1.233 0.0 0\nM  V30 9 H 2.394 1.492 0.0 0\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 1 1 1 2\nM  V30 2 1 2 3\nM  V30 3 1 3 4\nM  V30 4 1 2 5\nM  V30 5 1 5 6\nM  V30 6 1 4 7\nM  V30 7 1 7 8\nM  V30 8 1 8 9\nM  V30 END BOND\nM  V30 BEGIN SGROUP\nM  V30 1 SUP 1 ATOMS=(1 1) XBONDS=(1 1) BRKXYZ=(9 0.433000 -0.250000 0.000000-\nM  V30  0.000000 0.000000 0.000000 0.000000 0.000000 0.000000) LABEL=H CLASS=-\nM  V30 LGRP\nM  V30 2 SUP 2 ATOMS=(1 9) XBONDS=(1 8) BRKXYZ=(9 -0.483000 -0.129500 0.00000-\nM  V30 0 0.000000 0.000000 0.000000 0.000000 0.000000 0.000000) LABEL=H CLASS-\nM  V30 =LGRP\nM  V30 3 SUP 3 ATOMS=(7 2 3 4 5 6 7 8) XBONDS=(2 1 8) BRKXYZ=(9 -0.433000 0.2-\nM  V30 50000 0.000000 0.483000 0.129500 0.000000 0.000000 0.000000 0.000000) -\nM  V30 LABEL=_Peptide1 CLASS=AA SAP=(3 2 1 Al) SAP=(3 8 9 Br) NATREPLACE=AA/A\nM  V30 END SGROUP\nM  V30 END CTAB\nM  V30 END TEMPLATE\nM  END\n>  <type>\nmonomerTemplate\n\n>  <modificationType>\nNatural amino acid2222222;ssssss;\n\n>  <aliasHELM>\n_Peptide1_HELM(%\\x3C!--&?@ЭТОПРОВАЛ\n\n>  <idtAliases>\nbase=_Peptide1\n\n$$$$\n';

    const { error, loggedErrors } =
      await updateMonomersLibraryAndGetLoggedErrors(page, sdf);
    expect(error).toBeNull();
    expect(loggedErrors).toContain(
      '_Peptide1: The HELM alias must consist only of',
    );
    expect(await Library(page).isMonomerExist(Peptide._Peptide1)).toBe(false);
  });
});
