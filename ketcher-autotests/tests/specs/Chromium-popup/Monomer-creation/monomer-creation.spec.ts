import { erase } from '@utils/common/canvas/helpers';
import { Page, expect } from '@playwright/test';
import { test } from '@fixtures';
import { LeftToolbar } from '@tests/pages/molecules/LeftToolbar';
import {
  openFileAndAddToCanvasAsNewProject,
  openFileAndAddToCanvasAsNewProjectMacro,
  pasteFromClipboardAndOpenAsNewProject,
  pasteFromClipboardAndOpenAsNewProjectMacro,
} from '@utils/files/readFile';
import {
  MacroFileType,
  selectAllStructuresOnCanvas,
  takeEditorScreenshot,
  takeElementScreenshot,
} from '@utils/canvas';
import { clickOnCanvas } from '@utils/clicks';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import {
  bondTwoMonomers,
  getBondLocator,
} from '@utils/macromolecules/polymerBond';
import {
  dragTo,
  MolFileFormat,
  resetZoomLevelToDefault,
  SdfFileFormat,
  SequenceFileFormat,
  shiftCanvas,
} from '@utils/index';
import {
  createMonomer,
  CreateMonomerDialog,
  deselectAtomAndBonds,
} from '@tests/pages/molecules/canvas/CreateMonomerDialog';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { CommonTopLeftToolbar } from '@tests/pages/common/CommonTopLeftToolbar';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { TopRightToolbar } from '@tests/pages/molecules/TopRightToolbar';
import { RightToolbar } from '@tests/pages/molecules/RightToolbar';
import { BottomToolbar } from '@tests/pages/molecules/BottomToolbar';
import {
  AminoAcidNaturalAnalogue,
  MonomerType,
  NucleotideNaturalAnalogue,
} from '@tests/pages/constants/createMonomerDialog/Constants';
import {
  getMonomerLocator,
  getSymbolLocator,
  AttachmentPoint,
} from '@utils/macromolecules/monomer';
import { Library } from '@tests/pages/macromolecules/Library';
import { Peptide } from '@tests/pages/constants/monomers/Peptides';
import { Sugar } from '@tests/pages/constants/monomers/Sugars';
import { Base } from '@tests/pages/constants/monomers/Bases';
import { Phosphate } from '@tests/pages/constants/monomers/Phosphates';
import { Nucleotide } from '@tests/pages/constants/monomers/Nucleotides';
import { Chem } from '@tests/pages/constants/monomers/Chem';
import { collapseMonomer, expandMonomer } from '@utils/canvas/monomer/helpers';
import { getAbbreviationLocator } from '@utils/canvas/s-group-signes/getAbbreviationLocator';
import {
  FileType,
  verifyFileExport,
  verifyHELMExport,
  verifyPNGExport,
  verifySVGExport,
} from '@utils/files/receiveFileComparisonData';
import {
  PeptideLetterCodeType,
  SequenceMonomerType,
} from '@tests/pages/constants/monomers/Constants';
import { MacromoleculesFileFormatType } from '@tests/pages/constants/fileFormats/macroFileFormats';
import { SaveStructureDialog } from '@tests/pages/common/SaveStructureDialog';
import { ErrorMessageDialog } from '@tests/pages/common/ErrorMessageDialog';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';
import { MacromoleculesTopToolbar } from '@tests/pages/macromolecules/MacromoleculesTopToolbar';
import { NotificationMessageBanner } from '@tests/pages/molecules/canvas/createMonomer/NotificationMessageBanner';
import {
  ErrorMessage,
  InfoMessage,
} from '@tests/pages/constants/notificationMessageBanner/Constants';
import { MonomerPreviewTooltip } from '@tests/pages/macromolecules/canvas/MonomerPreviewTooltip';
import { NucleotidePresetSection } from '@tests/pages/molecules/canvas/createMonomer/NucleotidePresetSection';
import { NucleotidePresetTab } from '@tests/pages/molecules/canvas/createMonomer/constants/nucleiotidePresetSection/Constants';
import { NotificationBannerOnMacro } from '@tests/pages/macromolecules/canvas/NotificationBannerOnMacro';

let page: Page;
test.beforeAll(async ({ initMoleculesCanvas }) => {
  page = await initMoleculesCanvas();
});
test.afterAll(async ({ closePage }) => {
  await closePage();
});
test.beforeEach(async ({ MoleculesCanvas: _ }) => {});

test('Create a monomer stays enabled after a mode round trip (#12252)', async () => {
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  const createMonomerButton = LeftToolbar(page).createMonomerButton;
  await expect(createMonomerButton).toBeEnabled();

  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
  await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();

  await expect(createMonomerButton).toBeEnabled();
});

test('1. Check that a monomer creation wizard button added to the sidebar', async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that a monomer creation wizard button added to the sidebar
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Validate that a monomer creation wizard button visible
   *
   * Version 3.7
   */
  const createMonomerButton = LeftToolbar(page).createMonomerButton;
  await expect(createMonomerButton).toBeVisible();
});

test('2. Check that tooltip appears on hovering to wizard button', async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that tooltip appears on hovering to wizard button
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Hover mouse over monomer creation wizard button
   *      3. Validate that a tooltip appears
   *
   * Version 3.7
   */
  const createMonomerButton = LeftToolbar(page).createMonomerButton;
  await createMonomerButton.hover();
  await expect(createMonomerButton).toHaveAttribute(
    'title',
    'Create a monomer (Ctrl+M)',
  );
});

interface IMoleculesForMonomerCreation {
  testDescription: string;
  MoleculeSMARTS: string;
  AtomIDsToExclude?: string[];
  BondIDsToExclude?: string[];
  // Set shouldFail to true if you expect test to fail because of existed bug and put issues link to issueNumber
  shouldFail?: boolean;
  // issueNumber is mandatory if shouldFail === true
  issueNumber?: string;
  // set pageReloadNeeded to true if you need to restart ketcher before test (f.ex. to restart font renderer)
  pageReloadNeeded?: boolean;
}

const eligableMolecules: IMoleculesForMonomerCreation[] = [
  {
    testDescription:
      '1. One simple single bonds to the part of the structure that is not selected',
    MoleculeSMARTS: '[#6]-[#6]-[#6]',
    AtomIDsToExclude: ['0'],
  },
  {
    testDescription:
      '2. Five simple single bonds to the part of the structure that is not selected',
    MoleculeSMARTS:
      '[#6]-[#6](-[#6])-[#6]-[#6](-[#6])-[#6]-[#6](-[#6])-[#6]-[#6](-[#6])-[#6]-[#6](-[#6])-[#6]',
    AtomIDsToExclude: ['0', '5', '8', '11', '14'],
  },
  {
    testDescription:
      '3. Eight simple single bonds to the part of the structure that is not selected',
    MoleculeSMARTS:
      '[#6]-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6]-[#6]',
    AtomIDsToExclude: ['0', '2', '4', '6', '8', '10', '12', '14'],
  },
  {
    testDescription: '4. Chemical structure contains a whole data S-group',
    MoleculeSMARTS: 'CCCC |SgD:1,2:aaa:aaa::: :|',
    AtomIDsToExclude: ['0'],
  },
];

for (const eligableMolecule of eligableMolecules) {
  test(`3. Check that ${eligableMolecule.testDescription} eligable for monomer creation`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that if a chemical structure is selected on canvas and that
     *              chemical structure not fulfils the requirements (2.1), a monomer
     *              creation wizard button is disabled
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Validate that the monomer creation wizard button is enabled
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      eligableMolecule.MoleculeSMARTS,
    );
    await deselectAtomAndBonds(
      page,
      eligableMolecule.AtomIDsToExclude,
      eligableMolecule.BondIDsToExclude,
    );
    await expect(LeftToolbar(page).createMonomerButton).toBeEnabled();
  });
}

const nonEligableMolecules: IMoleculesForMonomerCreation[] = [
  {
    testDescription:
      '1. Structure have more than eight, simple single bonds to the part of the structure',
    MoleculeSMARTS:
      '[#6]-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6](-[#6])-[#6]',
    AtomIDsToExclude: ['0', '2', '4', '6', '8', '10', '12', '14', '15'],
  },
  {
    testDescription: '4. Single Up/Down bond to unselected structure',
    MoleculeSMARTS:
      'VmpDRDAxMDAEAwIBAAAAAAAAAAAAAAAAAAAAAAUIBAAAAB4AGggCAAMAGwgCAAQAAAEkAAAAAgACAOn9BQBBcmlhbAMA6f0PAFRpbWVzIE5ldyBSb21hbgADMgAIAP///////wAAAAAAAP//AAAAAP////8AAAAA//8AAAAA/////wAAAAD/////AAD//wGAAAAAABAIAgABAA8IAgABAAQCEAAWAPwABQXBAOv/zgD6+vQAA4AEAAAABIAFAAAAAAIIACsALQD7+hkAAAAEgAYAAAAAAggADgAPAPv6GQAwBAEABzEEEAAFAAAABwAAAAgAAAAFAAAARgQBAAIAAASABwAAAAACCAAAAAAAAAAAAAAABIAIAAAAAAIIAAAAAAD19TMAAAAFgAkAAAAEBgQABQAAAAUGBAAGAAAAAAAFgAoAAAAEBgQABgAAAAUGBAAHAAAAAAAFgAsAAAAEBgQABgAAAAUGBAAIAAAAAQYCAAgAAAAHgAAAAAAEAhAAAAAAAPX1MwAAAAAA9fUzAAAKAgAHAAcKAgALAD0KAgAAAAaAAAAAAAACCAAAAAAA9fUzAAEHAQABCAcBAAAABxIAAQAAAAMAYADIAAAAQ2hpcmFsAAAAAAAAAAAAAAAA',
    AtomIDsToExclude: ['3'],
  },
  {
    testDescription: '5. Double Cis/Trans bond to unselected structure',
    MoleculeSMARTS:
      'VmpDRDAxMDAEAwIBAAAAAAAAAAAAAAAAAAAAAAUIBAAAAB4AGggCAAMAGwgCAAQAAAEkAAAAAgACAOn9BQBBcmlhbAMA6f0PAFRpbWVzIE5ldyBSb21hbgADMgAIAP///////wAAAAAAAP//AAAAAP////8AAAAA//8AAAAA/////wAAAAD/////AAD//wGAAAAAABAIAgABAA8IAgABAAQCEAAUIAYB853rAOsf2QDokx8BA4AEAAAABIAFAAAAAAIIACoALQD7+hkAAAAEgAYAAAAAAggADgAPAPv6GQAwBAEABzEEEAAFAAAABwAAAAgAAAAFAAAARgQBAAIAAASABwAAAAACCAAAAAAAAAAAAAAABIAIAAAAAAIIAAAAAAD19TMAAAAFgAkAAAAEBgQABQAAAAUGBAAGAAAAAAAFgAoAAAAEBgQABgAAAAUGBAAHAAAAAAAFgAsAAAAEBgQABgAAAAUGBAAIAAAAAAYCAAIAAQYCAAgAAAAHgAAAAAAEAhAAAAAAAPX1MwAAAAAA9fUzAAAKAgAHAAcKAgALAD0KAgAAAAaAAAAAAAACCAAAAAAA9fUzAAEHAQABCAcBAAAABxIAAQAAAAMAYADIAAAAQ2hpcmFsAAAAAAAAAAAAAAAA',
    AtomIDsToExclude: ['3'],
  },
  {
    testDescription: '6. Double bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](=[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '7. Triple bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](#[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '8. Any bond to unselected structure',
    MoleculeSMARTS:
      'VmpDRDAxMDAEAwIBAAAAAAAAAAAAAAAAAAAAAAUIBAAAAB4AGggCAAMAGwgCAAQAAAEkAAAAAgACAOn9BQBBcmlhbAMA6f0PAFRpbWVzIE5ldyBSb21hbgADMgAIAP///////wAAAAAAAP//AAAAAP////8AAAAA//8AAAAA/////wAAAAD/////AAD//wGAAAAAABAIAgABAA8IAgABAAQCEAAAIPcAwN7kAAAgygDm1BgBA4AEAAAABIAFAAAAAAIIAAAALQAT+xkAAAAEgAYAAAAAAggAAAAPABP7GQAAAASABwAAAAACCAAAAAAAAAAAAAAABIAIAAAAAAIIAAAAAAAl9jMAAAAFgAkAAAAEBgQABQAAAAUGBAAGAAAAAAAFgAoAAAAEBgQABgAAAAUGBAAHAAAAAAYCAP//AAAFgAsAAAAEBgQABgAAAAUGBAAIAAAAAAAAAAAAAAAAAA==',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '9. Aromatic bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](:[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '10. Single/Double bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](!:;-,=[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '11. Single/Aromatic bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](-[#6])[#6]',
    AtomIDsToExclude: ['3'],
  },
  {
    testDescription: '12. Single/Double bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](!:;-,=[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '13. Single/Aromatic bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6]([#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '14. Double/Aromatic bond to unselected structure',
    MoleculeSMARTS: '[#6]-[#6](=,:[#6])-[#6]',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '15. Dative bond to unselected structure',
    MoleculeSMARTS:
      'VmpDRDAxMDAEAwIBAAAAAAAAAAAAAAAAAAAAAAUIBAAAAB4AGggCAAMAGwgCAAQAAAEkAAAAAgACAOn9BQBBcmlhbAMA6f0PAFRpbWVzIE5ldyBSb21hbgADMgAIAP///////wAAAAAAAP//AAAAAP////8AAAAA//8AAAAA/////wAAAAD/////AAD//wGAAAAAABAIAgABAA8IAgABAAQCEAAAwOQA7YSqAADAtwAUe94AA4AEAAAABIAFAAAAAAIIAAAALQAT+xkAAAAEgAYAAAAAAggAAAAPABP7GQAAAASABwAAAAACCAAAAAAAAAAAAAAABIAIAAAAAAIIAAAAAAAm9jMAAAAFgAkAAAAEBgQABQAAAAUGBAAGAAAAAAAFgAoAAAAEBgQABgAAAAUGBAAHAAAAAAYCAAAQAAAFgAsAAAAEBgQABgAAAAUGBAAIAAAAAAAAAAAAAAAAAA==',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '16. Hydrogen bond to unselected structure',
    MoleculeSMARTS:
      'VmpDRDAxMDAEAwIBAAAAAAAAAAAAAAAAAAAAAAUIBAAAAB4AGggCAAMAGwgCAAQAAAEkAAAAAgACAOn9BQBBcmlhbAMA6f0PAFRpbWVzIE5ldyBSb21hbgADMgAIAP///////wAAAAAAAP//AAAAAP////8AAAAA//8AAAAA/////wAAAAD/////AAD//wGAAAAAABAIAgABAA8IAgABAAQCEAAVIPcAcufrAOsfygBo3R8BA4AEAAAABIAFAAAAAAIIACoALQD7+hkAAAAEgAYAAAAAAggADgAPAPv6GQAAAASABwAAAAACCAAAAAAAAAAAAAAABIAIAAAAAAIIAAAAAAD19TMAAAAFgAkAAAAEBgQABQAAAAUGBAAGAAAAAAAFgAoAAAAEBgQABgAAAAUGBAAHAAAAAAYCAABAAAAFgAsAAAAEBgQABgAAAAUGBAAIAAAAAAAAAAAAAAAAAA==',
    AtomIDsToExclude: ['2'],
  },
  {
    testDescription: '17. Chemical structure contains part of an S-group',
    MoleculeSMARTS: 'CCCC |SgD:1,2:aaa:aaa::: :|',
    AtomIDsToExclude: ['0', '1'],
  },
  {
    testDescription: '19. Chemical structure contain any R-groups',
    MoleculeSMARTS: 'C%91.CC%92.[*:3]%92%91 |$;;;_R3$|',
    AtomIDsToExclude: ['0'],
  },
  {
    testDescription:
      '20. Chemical structure contain any atoms from the extended table',
    MoleculeSMARTS: 'C(*CC)C',
    AtomIDsToExclude: ['3'],
  },
];

for (const nonEligableMolecule of nonEligableMolecules) {
  test(`3. Check that ${nonEligableMolecule.testDescription} not eligable for monomer creation`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that wizard button not appear if the selected chemical
     *              structure have more than eight, simple single bonds to the part
     *              of the structure that is not selected
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Validate that the monomer creation wizard button is disabled
     *
     * Version 3.7
     */

    await pasteFromClipboardAndOpenAsNewProject(
      page,
      nonEligableMolecule.MoleculeSMARTS,
    );
    await deselectAtomAndBonds(
      page,
      nonEligableMolecule.AtomIDsToExclude,
      nonEligableMolecule.BondIDsToExclude,
    );
    await expect(LeftToolbar(page).createMonomerButton).toBeDisabled();
  });
}

test(`4. Check that when user clicks on the "Create monomer" button the structure is loaded in the monomer creation wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that when user clicks on the "Create monomer" button the structure
   *              is loaded in the monomer creation wizard with blank properties
   *              (no monomer type, name, symbol, etc.) and with default attachment points.
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create monomer" button
   *      5. Take screenshot to validate initial wizard state
   *
   * Version 3.7
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await expect(LeftToolbar(page).createMonomerButton).toBeEnabled();
  await LeftToolbar(page).createMonomer();
  await takeEditorScreenshot(page);
  await CreateMonomerDialog(page).discard();
});

test(`4.1 Check that a contracted abbreviation is loaded expanded in the monomer creation wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7637
   * Description: Check that when the selection contains a contracted functional group,
   *              only its chemical structure is loaded into the wizard, expanded
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load CH3 bonded to a contracted Tos abbreviation
   *      3. Select whole structure
   *      4. Press "Create monomer" button
   *      5. Validate that the wizard shows the atoms of Tos instead of the abbreviation
   *
   * Version 3.23
   */
  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Chromium-popup/Create-monomer/methyl-tosyl-contracted.ket',
  );
  await selectAllStructuresOnCanvas(page);

  await expect(LeftToolbar(page).createMonomerButton).toBeEnabled();
  await LeftToolbar(page).createMonomer();
  await expect(getAbbreviationLocator(page, { name: 'Tos' })).toHaveCount(0);
  await expect(getAtomLocator(page, { atomLabel: 'S' })).toHaveCount(1);
  await CreateMonomerDialog(page).discard();
});

test(`4.2 Check that several contracted abbreviations are loaded expanded in the monomer creation wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7637
   * Description: Check that when the selection contains several contracted functional groups,
   *              only their chemical structure is loaded into the wizard, expanded
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load aspirin drawn with contracted OAc and CO2H abbreviations
   *      3. Select whole structure
   *      4. Press "Create monomer" button
   *      5. Validate that the wizard shows the atoms of OAc and CO2H instead of the abbreviations
   *
   * Version 3.23
   */
  await openFileAndAddToCanvasAsNewProject(
    page,
    'KET/Chromium-popup/Create-monomer/aspirin-with-abbreviations.ket',
  );
  await selectAllStructuresOnCanvas(page);

  await expect(LeftToolbar(page).createMonomerButton).toBeEnabled();
  await LeftToolbar(page).createMonomer();
  await expect(getAbbreviationLocator(page, { name: 'OAc' })).toHaveCount(0);
  await expect(getAbbreviationLocator(page, { name: 'CO2H' })).toHaveCount(0);
  await expect(getAtomLocator(page, { atomLabel: 'O' })).toHaveCount(4);
  await CreateMonomerDialog(page).discard();
});

test.fail(
  `5. Check that the toolbar icons are disabled/enabled when the monomer creation wizard is active`,
  async () => {
    // Bug: https://github.com/epam/ketcher/issues/7581
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that the toolbar icons are disabled/enabled when the monomer creation wizard is active
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Press "Create monomer" button
     *      5. Validate that the toolbar icons are disabled/enabled
     *
     * Version 3.7
     */

    const commonTopLeftToolbar = CommonTopLeftToolbar(page);
    const indigoFunctionsToolbar = IndigoFunctionsToolbar(page);
    const commonTopRightToolbar = CommonTopRightToolbar(page);
    const topRightToolbar = TopRightToolbar(page);
    const rightToolbar = RightToolbar(page);
    const bottomToolbar = BottomToolbar(page);

    const commonLeftToolbar = CommonLeftToolbar(page);
    const leftToolbar = LeftToolbar(page);
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await leftToolbar.createMonomer();
    try {
      await Promise.all([
        expect(commonTopLeftToolbar.clearCanvasButton).toBeDisabled(),
        expect(commonTopLeftToolbar.openButton).toBeDisabled(),
        expect(commonTopLeftToolbar.saveButton).toBeDisabled(),
        expect(commonTopLeftToolbar.undoButton).toBeEnabled(),
        expect(commonTopLeftToolbar.redoButton).toBeEnabled(),
        expect(indigoFunctionsToolbar.aromatizeButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.dearomatizeButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.layoutButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.cleanUpButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.calculateCIPButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.checkStructureButton).toBeDisabled(),
        expect(indigoFunctionsToolbar.calculatedValuesButton).toBeDisabled(),
        expect(
          indigoFunctionsToolbar.addRemoveExplicitHydrogensButton,
        ).toBeDisabled(),
        expect(indigoFunctionsToolbar.ThreeDViewerButton).toBeDisabled(),
        expect(
          commonTopRightToolbar.ketcherModeSwitcherCombobox,
        ).toBeDisabled(),
        expect(commonTopRightToolbar.fullScreenButton).toBeEnabled(),
        expect(commonTopRightToolbar.helpButton).toBeDisabled(),
        expect(commonTopRightToolbar.aboutButton).toBeDisabled(),
        expect(commonTopRightToolbar.zoomSelector).toBeEnabled(),
        expect(topRightToolbar.settingsButton).toBeDisabled(),

        expect(rightToolbar.hydrogenButton).toBeDisabled(),
        expect(rightToolbar.carbonButton).toBeDisabled(),
        expect(rightToolbar.nitrogenButton).toBeDisabled(),
        expect(rightToolbar.oxygenButton).toBeDisabled(),
        expect(rightToolbar.sulfurButton).toBeDisabled(),
        expect(rightToolbar.phosphorusButton).toBeDisabled(),
        expect(rightToolbar.fluorineButton).toBeDisabled(),
        expect(rightToolbar.chlorineButton).toBeDisabled(),
        expect(rightToolbar.bromineButton).toBeDisabled(),
        expect(rightToolbar.iodineButton).toBeDisabled(),
        expect(rightToolbar.periodicTableButton).toBeDisabled(),
        expect(rightToolbar.anyAtomButton).toBeDisabled(),
        expect(rightToolbar.extendedTableButton).toBeDisabled(),

        expect(commonLeftToolbar.handToolButton).toBeEnabled(),
        expect(commonLeftToolbar.areaSelectionDropdownButton).toBeEnabled(),
        expect(leftToolbar.chainButton).toBeDisabled(),
        expect(leftToolbar.stereochemistryButton).toBeDisabled(),
        expect(leftToolbar.chargePlusButton).toBeDisabled(),
        expect(leftToolbar.chargeMinusButton).toBeDisabled(),
        expect(leftToolbar.sGroupButton).toBeDisabled(),
        expect(leftToolbar.rGroupToolsButton).toBeDisabled(),
        expect(leftToolbar.createMonomerButton).toBeDisabled(),
        expect(leftToolbar.reactionPlusToolButton).toBeDisabled(),
        expect(leftToolbar.arrowToolsButton).toBeDisabled(),
        expect(leftToolbar.reactionMappingToolButton).toBeDisabled(),
        expect(leftToolbar.shapeToolsButton).toBeDisabled(),
        expect(leftToolbar.addTextButton).toBeDisabled(),
        expect(leftToolbar.addImageButton).toBeDisabled(),

        expect(bottomToolbar.benzeneButton).toBeDisabled(),
        expect(bottomToolbar.cyclopentadieneButton).toBeDisabled(),
        expect(bottomToolbar.cyclohexaneButton).toBeDisabled(),
        expect(bottomToolbar.cyclopentaneButton).toBeDisabled(),
        expect(bottomToolbar.cyclopropaneButton).toBeDisabled(),
        expect(bottomToolbar.cyclobutaneButton).toBeDisabled(),
        expect(bottomToolbar.cycloheptaneButton).toBeDisabled(),
        expect(bottomToolbar.cyclooctaneButton).toBeDisabled(),
        expect(bottomToolbar.structureLibraryButton).toBeDisabled(),
      ]);
    } finally {
      await CreateMonomerDialog(page)
        .discard()
        .catch(() => {});
    }
  },
);

test(`5.1. Open and Save buttons are disabled in the monomer creation wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/10196
   * Description: The "Open..." and "Save as..." icons should be disabled in the
   *              Creation Wizard mode. Otherwise loading a structure over the
   *              wizard would cause errors.
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect an atom not needed for monomer
   *      4. Press "Create monomer" button
   *      5. Validate that the Open and Save buttons are disabled
   */
  const commonTopLeftToolbar = CommonTopLeftToolbar(page);
  const leftToolbar = LeftToolbar(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await leftToolbar.createMonomer();
  try {
    await expect(commonTopLeftToolbar.openButton).toBeDisabled();
    await expect(commonTopLeftToolbar.saveButton).toBeDisabled();
  } finally {
    await CreateMonomerDialog(page)
      .discard()
      .catch(() => {});
  }
});

const eightAttachmentPointsMolecules: IMoleculesForMonomerCreation[] = [
  {
    testDescription:
      '1. Eight attachment points molecule attached to two atoms',
    MoleculeSMARTS: 'Br(Br(C)(C)(C)C)(C)(C)(C)C',
    AtomIDsToExclude: ['2', '3', '4', '5', '6', '7', '8', '9'],
  },
  {
    testDescription:
      '2. Eight attachment points molecule attached to eight atoms',
    MoleculeSMARTS: 'CBrBr(C)Br(C)Br(C)Br(C)Br(C)Br(C)BrC',
    AtomIDsToExclude: ['0', '3', '5', '7', '9', '11', '13', '15'],
  },
];

for (const eightAttachmentPointsMolecule of eightAttachmentPointsMolecules) {
  test(`6. Check that ${eightAttachmentPointsMolecule.testDescription} has correct leaving groups and bonds`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: 1. Check that the default attachment points is attachment atom is the atom
     *                 within the selected structure that has a simple single bond with the
     *                 non-selected part of the structure
     *              2. Check that the default attachment points is the leaving group atom (a hydrogen)
     *                 is added by default at the end of the bond connecting the attachment atom and
     *                 the non-selected part of the structure
     *              3. Check that leaving group atoms are marked (see mockups), until the user confirms
     *                 (clicks OK) on the warning message in the error/warning area at the bottom for
     *                 the wizard: "Attachment points are set by default with hydrogens as leaving groups."
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Press "Create Monomer" button
     *      5. Take a screenshot of the canvas validate leaving groups and bonds
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(
      page,
      eightAttachmentPointsMolecule.MoleculeSMARTS,
    );
    await deselectAtomAndBonds(
      page,
      eightAttachmentPointsMolecule.AtomIDsToExclude,
      eightAttachmentPointsMolecule.BondIDsToExclude,
    );
    await LeftToolbar(page).createMonomer();
    await takeEditorScreenshot(page);
    expect(
      await NotificationMessageBanner(
        page,
        InfoMessage.defaultAttachmentPoints,
      ).getNotificationMessage(),
    ).toContain(
      'Attachment points are set by default with hydrogens as leaving groups.',
    );
    await CreateMonomerDialog(page).discard();
  });
}

test(`7. Check that monomer Type defaults to CHEM when wizard opens`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/8248
   * Description: Verify that when a structure is selected and the wizard is entered, the monomer type is prefilled with CHEM
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Check that monomer Type field is set to CHEM by default
   *
   * Version 3.11
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();

  await expect(CreateMonomerDialog(page).typeCombobox).toContainText('CHEM');
  await CreateMonomerDialog(page).discard();
});

test(`8. Check options from the drop-down menu Type`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check options from the drop-down menu Type
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Check options from the drop-down menu Type are in place
   *
   * Version 3.7
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await CreateMonomerDialog(page).typeCombobox.click();
  await Promise.all([
    expect(page.getByTestId(MonomerType.AminoAcid)).toContainText('Amino acid'),
    expect(page.getByTestId(MonomerType.Sugar)).toContainText('Sugar'),
    expect(page.getByTestId(MonomerType.Base)).toContainText('Base'),
    expect(page.getByTestId(MonomerType.Phosphate)).toContainText('Phosphate'),
    expect(page.getByTestId(MonomerType.NucleotideMonomer)).toContainText(
      'Nucleotide (monomer)',
    ),
    expect(page.getByTestId(MonomerType.CHEM)).toContainText('CHEM'),
    expect(page.getByTestId(MonomerType.NucleotidePreset)).toContainText(
      'Nucleotide (preset)',
    ),
  ]);
  await page.getByTestId(MonomerType.AminoAcid).click();
  await CreateMonomerDialog(page).discard();
});

test(`9. Check that mandatory fields validation is shown when submitting empty wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that submitting the wizard without filling required fields shows
   *              an error message: "Mandatory fields must be filled." while the default type remains selected
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Validate that Type drop-down is prefilled with CHEM
   *      6. Press Submit button
   *      7. Verify that the error message is displayed
   *      8. Take screenshot to validate that Code field is highlighted as mandatory
   *
   * Version 3.11
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await expect(CreateMonomerDialog(page).typeCombobox).toContainText('CHEM');
  await CreateMonomerDialog(page).submit();
  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    ).getNotificationMessage(),
  ).toEqual('Mandatory fields must be filled.');
  await takeElementScreenshot(page, CreateMonomerDialog(page).codeEditbox);
  await CreateMonomerDialog(page).discard();
});

test(`10. Check that monomer can be created with empty name using symbol as fallback`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: 1. Verify that the "Monomer name" field is present in the monomer creation wizard
   *              2. Check that if no name is entered, the monomer is created successfully using the symbol value as name
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Select Type - Amino acid
   *      6. Enter Symbol value
   *      7. Leave Name field empty
   *      8. Press Submit button
   *      9. Verify that the monomer is created successfully
   *
   * Version 3.7
   */
  const testSymbol = 'TestSymbol';
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await CreateMonomerDialog(page).selectType(MonomerType.AminoAcid);
  await CreateMonomerDialog(page).setCode(testSymbol);
  await expect(CreateMonomerDialog(page).nameEditbox).toContainText('');
  await CreateMonomerDialog(page).selectNaturalAnalogue(
    AminoAcidNaturalAnalogue.A,
  );
  await CreateMonomerDialog(page).submit();
  await resetZoomLevelToDefault(page);

  // Verify monomer was created successfully by switching to macromolecules mode
  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(LayoutMode.Flex);
  const monomerOnMacro = getMonomerLocator(page, {
    monomerAlias: testSymbol,
  });
  await expect(monomerOnMacro).toBeVisible();
  await monomerOnMacro.hover();
  await MonomerPreviewTooltip(page).waitForBecomeVisible();
  expect(await MonomerPreviewTooltip(page).getTitleText()).toBe(testSymbol);
});

test(`11. Verify nucleotide type options are available in the wizard`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/8248
   * Description: Verify that when a structure is selected and the wizard is entered,
   *              the user can pick Nucleotide (monomer) and Nucleotide (preset) types
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Open Type drop-down and check Nucleotide options are present with expected titles
   *
   * Version 3.11
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.typeCombobox.click();

  const nucleotideMonomerOption = page.getByTestId(
    MonomerType.NucleotideMonomer,
  );
  const nucleotidePresetOption = page.getByTestId(MonomerType.NucleotidePreset);

  await expect(nucleotideMonomerOption).toHaveText('Nucleotide (monomer)');
  await expect(nucleotidePresetOption).toHaveText('Nucleotide (preset)');

  await page.keyboard.press('Escape');
  await createMonomerDialog.discard();
});

test(`12. Check that Nucleotide (preset) is placed 6 in the Type drop-down`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/8248
   * Description: Verify that Nucleotide (preset) option is displayed at the bottom of the Type list
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Press "Create Monomer" button
   *      5. Open Type drop-down and verify options order keeps Nucleotide (preset) last
   *
   * Version 3.11
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.typeCombobox.click();
  await page.getByTestId(MonomerType.AminoAcid).waitFor();

  const expectedOptionsOrder: MonomerType[] = [
    MonomerType.AminoAcid,
    MonomerType.Sugar,
    MonomerType.Base,
    MonomerType.Phosphate,
    MonomerType.NucleotideMonomer,
    MonomerType.NucleotidePreset,
    MonomerType.CHEM,
  ];

  const actualOptionsOrder = await page
    .locator('[data-testid$="-option"]')
    .evaluateAll((elements) =>
      elements
        .map((element) => element.dataset.testid ?? null)
        .filter((testId): testId is string => Boolean(testId)),
    );

  const monomerTypeOptionsOrder = actualOptionsOrder.filter((testId) =>
    expectedOptionsOrder.includes(testId as MonomerType),
  );

  expect(monomerTypeOptionsOrder).toEqual(expectedOptionsOrder);

  await page.keyboard.press('Escape');
  await createMonomerDialog.discard();
});

test(`13. Check preset Sugar/Base/Phosphate tabs allow editing monomer properties`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/8248
   * Description: Check that in Sugar, Base, and Phosphate tabs user can edit default and non-default fields
   *              (symbol, name, alias; natural analogue for Base) and values persist across tab switches.
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Press "Create Monomer" button
   *      4. Fill in Sugar, Base, and Phosphate tabs with test data (all fields)
   *      5. Switch between tabs to verify data persistence
   *
   * Version 3.11
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

  const dialog = CreateMonomerDialog(page);
  const presetSection = NucleotidePresetSection(page);

  await LeftToolbar(page).createMonomer();
  // shifting canvas to make tooltip appear fully
  await shiftCanvas(page, -150, 50);

  await dialog.selectType(MonomerType.NucleotidePreset);

  await presetSection.setName('PresetMonomer');

  await presetSection.setupSugar({
    atomIds: [2, 3],
    bondIds: [2],
    code: 'SugSym',
    name: 'SugarName',
    HELMAlias: 'SugAlias',
  });
  await presetSection.setupBase({
    atomIds: [0, 1],
    bondIds: [0],
    code: 'BaseSym',
    name: 'BaseName',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
    HELMAlias: 'BaseAlias',
  });
  await presetSection.setupPhosphate({
    atomIds: [4, 5],
    bondIds: [4],
    code: 'PhosSym',
    name: 'PhosphateName',
    HELMAlias: 'PhosAlias',
  });

  await presetSection.openTab(NucleotidePresetTab.Preset);
  await expect(presetSection.presetTab.nameEditbox).toHaveValue(
    'PresetMonomer',
  );

  await presetSection.openTab(NucleotidePresetTab.Sugar);
  await expect(presetSection.sugarTab.codeEditbox).toHaveValue('SugSym');
  await expect(presetSection.sugarTab.nameEditbox).toHaveValue('SugarName');
  await presetSection.openAliasesSection(NucleotidePresetTab.Sugar);
  await expect(
    presetSection.sugarTab.aliasesSection.helmAliasEditbox.getByRole(
      'combobox',
    ),
  ).toHaveValue('SugAlias');

  await presetSection.openTab(NucleotidePresetTab.Base);
  await expect(presetSection.baseTab.codeEditbox).toHaveValue('BaseSym');
  await expect(presetSection.baseTab.nameEditbox).toHaveValue('BaseName');
  await expect(presetSection.baseTab.naturalAnalogueCombobox).toContainText(
    'A',
  );

  await presetSection.openAliasesSection(NucleotidePresetTab.Base);
  await expect(
    presetSection.baseTab.aliasesSection.helmAliasEditbox.getByRole('combobox'),
  ).toHaveValue('BaseAlias');

  await presetSection.openTab(NucleotidePresetTab.Phosphate);
  await expect(presetSection.phosphateTab.codeEditbox).toHaveValue('PhosSym');
  await expect(presetSection.phosphateTab.nameEditbox).toHaveValue(
    'PhosphateName',
  );
  await presetSection.openAliasesSection(NucleotidePresetTab.Phosphate);
  expect(
    presetSection.phosphateTab.aliasesSection.helmAliasEditbox.getByRole(
      'combobox',
    ),
  ).toHaveValue('PhosAlias');

  await dialog.discard();
});

test(`14. Component tab is highlighted red when its property is invalid after submit`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/8248
   * Description: Check that if a component has invalid fields, after Submit the field is highlighted,
   *              the error message is shown, and the corresponding tab gets red highlight.
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Press "Create Monomer" button
   *      4. Define Sugar, Base, and Phosphate molecules with invalid symbols (e.g. <invalid name>)
   *      5. Press Submit and verify error states
   *
   * Version 3.11
   */
  await pasteFromClipboardAndOpenAsNewProject(page, 'CCCCCC');

  const dialog = CreateMonomerDialog(page);
  const presetSection = NucleotidePresetSection(page);

  await LeftToolbar(page).createMonomer();
  // shifting canvas to make tooltip appear fully
  await shiftCanvas(page, -150, 50);

  await dialog.selectType(MonomerType.NucleotidePreset);

  await presetSection.setupSugar({
    atomIds: [2, 3],
    bondIds: [2],
    code: '<invalid name>',
  });
  await presetSection.setupBase({
    atomIds: [0, 1],
    bondIds: [0],
    code: '<invalid name>',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  });
  await presetSection.setupPhosphate({
    atomIds: [4, 5],
    bondIds: [4],
    code: '<invalid name>',
  });

  await dialog.submit();

  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    ).getNotificationMessage(),
  ).toEqual('Mandatory fields must be filled.');

  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.invalidSymbol,
    ).getNotificationMessage(),
  ).toEqual(
    'The monomer code must consist only of uppercase and lowercase letters, numbers, hyphens (-), underscores (_), and asterisks (*).',
  );

  await presetSection.openTab(NucleotidePresetTab.Preset);
  await expect(presetSection.presetTab.nameEditbox).toHaveClass(/inputError/);
  await expect(page.getByTestId(NucleotidePresetTab.Preset)).toHaveClass(
    /errorTab/,
  );

  await presetSection.openTab(NucleotidePresetTab.Base);
  await expect(presetSection.baseTab.codeEditbox).toHaveClass(/inputError/);
  await expect(page.getByTestId(NucleotidePresetTab.Base)).toHaveClass(
    /errorTab/,
  );

  await presetSection.openTab(NucleotidePresetTab.Sugar);
  await expect(presetSection.sugarTab.codeEditbox).toHaveClass(/inputError/);
  await expect(page.getByTestId(NucleotidePresetTab.Sugar)).toHaveClass(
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

// test(`13. Confirm warning appears when changing type after Nucleotide (preset)`, async () => {
//   /*
//    * Test task: https://github.com/epam/ketcher/issues/8248
//    * Description: Check that switching from Nucleotide (preset) to another type shows confirmation modal,
//    *              Cancel keeps Nucleotide (preset) with entered data, Yes applies new type and reloads wizard
//    *
//    * Case:
//    *      1. Open Molecules canvas
//    *      2. Load molecule on canvas
//    *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
//    *      4. Press "Create Monomer" button
//    *      5. Select Nucleotide (preset) type and enter a name
//    *      6. Pick another type (e.g. CHEM) and verify confirmation modal
//    *      7. Cancel and verify type and data remain unchanged
//    *      8. Repeat change, confirm Yes, verify type changed to new value and fields reset
//    *
//    * Version 3.11
//    */
//   await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
//   await prepareMoleculeForMonomerCreation(page, ['0']);

//   const createMonomerDialog = CreateMonomerDialog(page);
//   const confirmDialog = ConfirmYourActionDialog(page);

//   await LeftToolbar(page).createMonomer();
//   await createMonomerDialog.selectType(MonomerType.NucleotidePreset);
//   await createMonomerDialog.setName('PresetName');
//   await expect(createMonomerDialog.typeCombobox).toContainText(
//     'Nucleotide (preset)',
//   );

//   await createMonomerDialog.selectType(MonomerType.CHEM);

//   await expect(confirmDialog.window).toBeVisible();
//   await expect(page.getByText('Confirm type change')).toBeVisible();
//   await expect(confirmDialog.messageBody).toHaveText(
//     'Changing the type will result in a loss of inputted data. Do you wish to proceed?',
//   );
//   await expect(confirmDialog.cancelButton).toBeVisible();
//   await expect(confirmDialog.yesButton).toBeVisible();

//   await confirmDialog.cancel();
//   await expect(confirmDialog.window).not.toBeVisible();
//   await expect(createMonomerDialog.typeCombobox).toContainText(
//     'Nucleotide (preset)',
//   );
//   await expect(createMonomerDialog.nameEditbox).toHaveValue('PresetName');

//   await createMonomerDialog.selectType(MonomerType.CHEM);
//   await expect(confirmDialog.window).toBeVisible();
//   await confirmDialog.yes();

//   await expect(createMonomerDialog.typeCombobox).toContainText('CHEM');
//   await expect(createMonomerDialog.nameEditbox).toHaveValue('');
// });

const eligableNames = [
  // Bug: https://github.com/epam/ketcher/issues/7745
  {
    description: '1. Longest Name',
    value:
      'N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-adenylyl-3-5-4-deamino-4-2-4-dimethylphenoxy-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-4-deamino-4-2-4-dimethylphenoxy-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-phenyl-acetyl-2-O-tetrahydromethoxypyranyl-guanylyl-3-5-N-4-dimethylethyl-phenyl-acetyl-2-O-tetrahydromethoxypyranyl-guanylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-adenylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-4-deamino-4-2-4-dimethylphenoxy-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-4-deamino-4-2-4-dimethylphenoxy-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-phenyl-acetyl-2-O-tetrahydromethoxypyranyl-guanylyl-3-5-4-deamino-4-2-4-dimethylphenoxy-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-adenylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-O-tetrahydromethoxypyranyl-cytidylyl-3-5-N-4-dimethylethyl-benzoyl-2-3-O-methoxymetylene-octadecakis-2-chlorophenyl-ester 5-2-dibromomethyl-benzoate',
  },
  { description: '2. Shortest Name', value: 's' },
  {
    description: '3. Name of special symbols',
    value: '-_*',
  },
  {
    description: '4. Name of with spaces',
    value: '1 2  3   4    5     6       End',
  },
];

for (const [index, eligableName] of eligableNames.entries()) {
  test(`11. Create monomer with ${eligableName.description}`, async () => {
    // Bug: https://github.com/epam/ketcher/issues/7745
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Entering a valid monomer name allows saving
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with eligable name
     *      5. Switch to Macromolecules editor
     *      6. Hover mouse over created monomer
     *      7. Validate monomer preview contains ${eligableName.value}
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      type: MonomerType.CHEM,
      code: `Test11-${index}`,
      name: eligableName.value,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
    const monomer = getMonomerLocator(page, {
      monomerAlias: `Test11-${index}`,
    });
    await monomer.hover({ force: true });
    await dragTo(page, monomer, { x: 100, y: 100 });
    await monomer.hover({ force: true });
    await MonomerPreviewTooltip(page).waitForBecomeVisible();
    expect(await MonomerPreviewTooltip(page).getTitleText()).toContain(
      eligableName.value,
    );
  });
}

const eligableCodes = [
  {
    description: '1. Longest Symbol (uppercase and lowercase letters, numbers)',
    value:
      'LongestSymbolabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890',
  },
  { description: '2. Shortest Symbol', value: 's' },
  {
    description: '3. Symbol of special characters',
    value: '-_*',
  },
  {
    description: '4. Symbol with all allowed characters',
    value: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890-_*',
  },
];

for (const eligableCode of eligableCodes) {
  test(`13. Create monomer with ${eligableCode.description}`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Entering a valid monomer name allows saving
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with eligable symbol value
     *      5. Switch to Macromolecules editor
     *      7. Validate that monomer with ${eligableCode.value} present on the canvas
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      type: MonomerType.CHEM,
      code: eligableCode.value,
      name: 'Temp',
    });
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
    const monomer = getMonomerLocator(page, {
      monomerAlias: eligableCode.value,
    });
    expect(await monomer.count()).toEqual(1);
  });
}

const nonEligableCodes = [
  {
    description: '1. Spaces only',
    code: '   ',
    type: MonomerType.CHEM,
    errorMessage: 'Mandatory fields must be filled.',
  },
  {
    description: '2. Incorrect characters',
    code: String.raw`!@#$%^&*()_-+{}[]~}<>;,.\|/:`,
    type: MonomerType.CHEM,
    errorMessage:
      'The monomer code must consist only of uppercase and lowercase letters, numbers, hyphens (-), underscores (_), and asterisks (*).',
  },
  {
    description: '3. Non-unique for one HELM class (Peptides-Amino Acids)',
    code: '1Nal',
    type: MonomerType.AminoAcid,
    naturalAnalogue: AminoAcidNaturalAnalogue.C,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '4. Non-unique for one HELM class (RNA-Sugars)',
    code: '12ddR',
    type: MonomerType.Sugar,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '5. Non-unique for one HELM class (RNA-Bases)',
    code: '2imen2',
    type: MonomerType.Base,
    naturalAnalogue: NucleotideNaturalAnalogue.C,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '6. Non-unique for one HELM class (RNA-Phosphates)',
    code: 'AmC12',
    type: MonomerType.Phosphate,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '7. Non-unique for one HELM class (RNA-Nucleotides)',
    code: '3Puro',
    type: MonomerType.NucleotideMonomer,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '8. Non-unique for one HELM class (RNA-CHEM)',
    code: '2-Bio',
    type: MonomerType.CHEM,
    errorMessage:
      'The code must be unique amongst peptide, RNA, or CHEM monomers.',
  },
  {
    description: '9. No code entered',
    code: '',
    type: MonomerType.CHEM,
    errorMessage: 'Mandatory fields must be filled.',
  },
];

for (const nonEligableCode of nonEligableCodes) {
  test(`14. Create monomer with ${nonEligableCode.description}`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Entering a invalid monomer code causes an error
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Try to create monomer with non-eligible code
     *      5. Validate error message is shown
     *
     * Version 3.7
     */
    const errorMessage = page.getByText(nonEligableCode.errorMessage);
    const createMonomerDialog = CreateMonomerDialog(page);

    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await LeftToolbar(page).createMonomer();
    await createMonomerDialog.selectType(nonEligableCode.type);
    await createMonomerDialog.setCode(nonEligableCode.code);
    await createMonomerDialog.setName('Temp');
    if (nonEligableCode.naturalAnalogue) {
      await createMonomerDialog.selectNaturalAnalogue(
        nonEligableCode.naturalAnalogue,
      );
    }
    await createMonomerDialog.submit();
    expect(await errorMessage.count()).toBeGreaterThan(0);
    await CreateMonomerDialog(page).discard();
  });
}

test(`15. Check that when selected amino acids in wizard Monomer natural analogue field is mandatory for it`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: 1. Check that when selected amino acids in wizard Monomer natural analogue field is mandatory for it
   *              2. Check that if no natural analogue is chosen, and the user clicks on Save/Finish in the wizard,
   *                 an error message appears in the error/warning area
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Amino acid type and no natural analogue
   *      5. Validate error message is shown
   *      6. Take screenshot to validate that Natural analogue drop-down is highlighted
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.AminoAcid);
  await createMonomerDialog.setCode('AminoAcid');
  await createMonomerDialog.setName('Temp');

  await createMonomerDialog.submit();
  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    ).getNotificationMessage(),
  ).toEqual('Mandatory fields must be filled.');
  await takeElementScreenshot(
    page,
    CreateMonomerDialog(page).naturalAnalogueCombobox,
  );
  await CreateMonomerDialog(page).discard();
});

test(`16. Check that when selected Base in wizard Monomer natural analogue field is mandatory for it`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: 1. Check that when selected Base in wizard Monomer natural analogue field is mandatory for it
   *              2. Check that if no natural analogue is chosen, and the user clicks on Save/Finish in the wizard,
   *                 an error message appears in the error/warning area
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Base type and no natural analogue
   *      5. Validate error message is shown
   *      6. Take screenshot to validate that Natural analogue drop-down is highlighted
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.Base);
  await createMonomerDialog.setCode('Base');
  await createMonomerDialog.setName('Temp');

  await createMonomerDialog.submit();
  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    ).getNotificationMessage(),
  ).toEqual('Mandatory fields must be filled.');
  await takeElementScreenshot(
    page,
    CreateMonomerDialog(page).naturalAnalogueCombobox,
  );
  await CreateMonomerDialog(page).discard();
});

test(`17. Check that when selected Nucleotide in wizard Monomer natural analogue field is mandatory for it`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: 1. Check that when selected Nucleotide in wizard Monomer natural analogue field is mandatory for it
   *              2. Check that if no natural analogue is chosen, and the user clicks on Save/Finish in the wizard,
   *                 an error message appears in the error/warning area
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Nucleotide type and no natural analogue
   *      5. Validate error message is shown
   *      6. Take screenshot to validate that Natural analogue drop-down is highlighted
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.NucleotideMonomer);
  await createMonomerDialog.setCode('Nucleotide');
  await createMonomerDialog.setName('Temp');

  await createMonomerDialog.submit();
  expect(
    await NotificationMessageBanner(
      page,
      ErrorMessage.emptyMandatoryFields,
    ).getNotificationMessage(),
  ).toEqual('Mandatory fields must be filled.');
  await takeElementScreenshot(
    page,
    CreateMonomerDialog(page).naturalAnalogueCombobox,
  );
  await CreateMonomerDialog(page).discard();
});

test(`18. Check drop-down grid for Natural analogue for Amino acid`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check drop-down grid for Natural analogue for Amino acid
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Amino acid type
   *      5. Click on Natural analogue
   *      6. Validate drop-down grid is displayed
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.AminoAcid);
  await createMonomerDialog.setCode('AminoAcid');
  await createMonomerDialog.setName('Temp');
  await createMonomerDialog.naturalAnalogueCombobox.click();
  await Promise.all(
    Object.values(AminoAcidNaturalAnalogue).map((testId) =>
      expect(page.getByTestId(testId)).toBeVisible(),
    ),
  );
  await createMonomerDialog.naturalAnalogueCombobox.click({ force: true });
  await CreateMonomerDialog(page).discard();
});

test(`19. Check drop-down grid for Natural analogue for Base`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check drop-down grid for Natural analogue for Base
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Base type
   *      5. Click on Natural analogue
   *      6. Validate drop-down grid is displayed
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.Base);
  await createMonomerDialog.setCode('Base');
  await createMonomerDialog.setName('Temp');
  await createMonomerDialog.naturalAnalogueCombobox.click();
  await Promise.all(
    Object.values(NucleotideNaturalAnalogue).map((testId) =>
      expect(page.getByTestId(testId)).toBeVisible(),
    ),
  );
  await createMonomerDialog.naturalAnalogueCombobox.click({ force: true });
  await CreateMonomerDialog(page).discard();
});

test(`20. Check drop-down grid for Natural analogue for Nucleotide`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check drop-down grid for Natural analogue for Nucleotide
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Nucleotide type
   *      5. Click on Natural analogue
   *      6. Validate drop-down grid is displayed
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.NucleotideMonomer);
  await createMonomerDialog.setCode('Base');
  await createMonomerDialog.setName('Temp');
  await createMonomerDialog.naturalAnalogueCombobox.click();
  await Promise.all(
    Object.values(NucleotideNaturalAnalogue).map((testId) =>
      expect(page.getByTestId(testId)).toBeVisible(),
    ),
  );
  await createMonomerDialog.naturalAnalogueCombobox.click({ force: true });
  await CreateMonomerDialog(page).discard();
});

test(`21. Check that if the user changes the monomer type after they've set a natural analogue, the natural analogue field is reset to blank`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that if the user changes the monomer type after they've
   *              set a natural analogue, the natural analogue field is reset to blank
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Nucleotide type, valid Symbol and Name and "A" natural analogue
   *      5. Change type to Base
   *      6. Validate natural analogue drop-down grid is empty (contains 'Select an analogue')
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.NucleotideMonomer);
  await createMonomerDialog.setCode('Base');
  await createMonomerDialog.setName('Temp');
  await createMonomerDialog.selectNaturalAnalogue(NucleotideNaturalAnalogue.A);
  await createMonomerDialog.selectType(MonomerType.Base);
  await expect(CreateMonomerDialog(page).naturalAnalogueCombobox).toContainText(
    'Select an analogue',
  );
  await CreateMonomerDialog(page).discard();
});

const monomersToCreate = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid',
    name: 'Amino Acid Test monomer',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
    libraryCard: Peptide.AminoAcid,
    helm: 'PEPTIDE1{[AminoAcid]}$$$$V2.0',
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar',
    name: 'Sugar Test monomer',
    libraryCard: Sugar.Sugar,
    helm: 'RNA1{[Sugar]}$$$$V2.0',
  },
  // {
  //   description: '3. Base',
  //   type: MonomerType.Base,
  //   code: 'Base',
  //   name: 'Base Test monomer',
  //   naturalAnalogue: NucleotideNaturalAnalogue.A,
  //   libraryCard: Base.Base,
  // },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate',
    name: 'Phosphate Test monomer',
    libraryCard: Phosphate.Phosphate,
    helm: 'RNA1{[Phosphate]}$$$$V2.0',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide',
    name: 'Nucleotide Test monomer',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
    libraryCard: Nucleotide.Nucleotide,
    helm: 'RNA1{[Nucleotide]}$$$$V2.0',
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM',
    name: 'CHEM Test monomer',
    libraryCard: Chem.CHEM,
    helm: 'CHEM1{[CHEM]}$$$$V2.0',
  },
];

for (const monomerToCreate of monomersToCreate) {
  test(`22. Create monomer with ${monomerToCreate.description}`, async () => {
    // Bug: https://github.com/epam/ketcher/issues/7745
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that when the user saves the monomer, the wizard is exited
     *              (and all appropriate tollbar icons enabled), that monomer is added
     *              to the library in the appropriate place with all attributes defined
     *              by the user, and it appears on canvas as an expanded monomer
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with some attributes
     *      5. Switch to Macromolecules editor
     *      6. Validate that monomer with ${monomerToCreate.symbol} present on the canvas
     *      7. Hover mouse over monomer and wait for preview tooltip
     *      8. Validate that preview tooltip displays correct monomer ${monomerToCreate.name}
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
    const monomer = getMonomerLocator(page, {
      monomerAlias: monomerToCreate.code,
    });
    expect(await monomer.count()).toEqual(1);

    await dragTo(page, monomer, { x: 450, y: 250 });
    await monomer.hover({ force: true });
    // dirty hack, delay should be removed after fix of https://github.com/epam/ketcher/issues/7745
    await page.waitForTimeout(1 * 1000);
    // await MonomerPreviewTooltip(page).waitForBecomeVisible();
    await expect(MonomerPreviewTooltip(page).window).toBeVisible();
    await expect(
      MonomerPreviewTooltip(page).monomerPreviewTooltipTitle,
    ).toContainText(monomerToCreate.name);
  });
}

test(`23. Check that if the user selects Discard/Cancel, the wizard is exited, and no monomer is saved`, async () => {
  /*
   * Test task: https://github.com/epam/ketcher/issues/7657
   * Description: Check that if the user selects Discard/Cancel, the wizard is exited, and no monomer is saved
   *
   * Case:
   *      1. Open Molecules canvas
   *      2. Load molecule on canvas
   *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
   *      4. Try to create monomer with Nucleotide type, valid Symbol and Name and "A" natural analogue
   *      5. Press Discard button
   *      6. Switch to Macromolecules editor
   *      7. Validate that no monomer is present on the canvas
   *
   * Version 3.7
   */
  const createMonomerDialog = CreateMonomerDialog(page);

  await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
  await deselectAtomAndBonds(page, ['0']);

  await LeftToolbar(page).createMonomer();
  await createMonomerDialog.selectType(MonomerType.NucleotideMonomer);
  await createMonomerDialog.setCode('Nucleotide');
  await createMonomerDialog.setName('Temp');
  await createMonomerDialog.selectNaturalAnalogue(NucleotideNaturalAnalogue.A);
  await CreateMonomerDialog(page).discard();

  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
  const monomer = getMonomerLocator(page, {});
  expect(await monomer.count()).toEqual(0);
});

for (const monomerToCreate of monomersToCreate) {
  test(`24. Check that created ${monomerToCreate.description} monomer can be selected and added on canvas via arrow button`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created monomer can be selected and added on canvas
     *              (Amino acid, Peptide, Sugar, Base, Phosphate, Nucleotide, CHEM)
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macromolecules editor
     *      6. Clear the canvas
     *      7. Find monomer in the Library and press arrow button on its card
     *      8. Validate that monomer appeared on the canvas
     *
     * Version 3.7
     */
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
      await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
        x: 0,
        y: 0,
        fromCenter: true,
      });
    } else {
      await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
      await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
      await deselectAtomAndBonds(page, ['0']);

      await createMonomer(page, {
        ...monomerToCreate,
      });
    }
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopLeftToolbar(page).clearCanvas();
    await Library(page).clickMonomerAutochain(monomerToCreate.libraryCard);

    const monomer = getMonomerLocator(page, {
      monomerAlias: monomerToCreate.code,
    });
    expect(await monomer.count()).toEqual(1);
  });
}

for (const monomerToCreate of monomersToCreate) {
  test(`24. Check that created ${monomerToCreate.description} monomer can be selected and added on canvas via drag and drop`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created monomer can be drag and dropped on canvas
     *              (Amino acid, Peptide, Sugar, Base, Phosphate, Nucleotide, CHEM)
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macromolecules editor
     *      6. Clear the canvas
     *      7. Find monomer in the Library and drag and drop it on canvas
     *      8. Validate that monomer appeared on the canvas
     *
     * Version 3.7
     */
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
      await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
        x: 0,
        y: 0,
        fromCenter: true,
      });
    } else {
      await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
      await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
      await deselectAtomAndBonds(page, ['0']);

      await createMonomer(page, {
        ...monomerToCreate,
      });
    }

    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopLeftToolbar(page).clearCanvas();
    await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
      x: 0,
      y: 0,
      fromCenter: true,
    });

    const monomer = getMonomerLocator(page, {
      monomerAlias: monomerToCreate.code,
    });
    expect(await monomer.count()).toEqual(1);
  });
}

const monomersToCreate25 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid25',
    name: 'Amino Acid Test monomer for test 25',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar25',
    name: 'Sugar Test monomer for test 25',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base25',
    name: 'Base Test monomer for test 25',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate25',
    name: 'Phosphate Test monomer for test 25',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide25',
    name: 'Nucleotide Test monomer for test 25',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM25',
    name: 'CHEM Test monomer for test 25',
  },
];

for (const monomerToCreate of monomersToCreate25) {
  test(`25. Check that created ${monomerToCreate.description} monomer can be contracted and expanded on canvas`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created monomer can be contracted and expanded on canvas
     *              (Amino acid, Peptide, Sugar, Base, Phosphate, Nucleotide, CHEM)
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Contract created monomer
     *      6. Delete atom outside the monomer
     *      7. Validate it appeared on the canvas
     *      8. Expand created monomer and click on its atom
     *      9. Take screenshot to validate monomer got expanded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });

    const monomerOnMicro = getAbbreviationLocator(page, {
      name: monomerToCreate.code,
    });
    expect(await monomerOnMicro.count()).toEqual(1);

    await expandMonomer(page, monomerOnMicro);
    await getAtomLocator(page, { atomId: 2 }).click();
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate26 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid26',
    name: 'Amino Acid Test monomer for test 26',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar26',
    name: 'Sugar Test monomer for test 26',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base26',
    name: 'Base Test monomer for test 26',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate26',
    name: 'Phosphate Test monomer for test 26',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide26',
    name: 'Nucleotide Test monomer for test 26',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM26',
    name: 'CHEM Test monomer for test 26',
  },
];

for (const monomerToCreate of monomersToCreate26) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`26. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from KET in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from KET in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to KET and validate the result
     *      6. Load saved monomer from KET as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.ket`,
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.ket`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate27 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid27',
    name: 'Amino Acid Test monomer for test 27',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar27',
    name: 'Sugar Test monomer for test 27',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base27',
    name: 'Base Test monomer for test 27',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate27',
    name: 'Phosphate Test monomer for test 27',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide27',
    name: 'Nucleotide Test monomer for test 27',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM27',
    name: 'CHEM Test monomer for test 27',
  },
];

for (const monomerToCreate of monomersToCreate27) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`27. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from MOL V2000 in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from MOL V2000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to MOL V2000 and validate the result
     *      6. Load saved monomer from MOL V2000 as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `Molfiles-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.mol`,
      FileType.MOL,
      MolFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `Molfiles-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.mol`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate28 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid28',
    name: 'Amino Acid Test monomer for test 28',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar28',
    name: 'Sugar Test monomer for test 28',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base28',
    name: 'Base Test monomer for test 28',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate28',
    name: 'Phosphate Test monomer for test 28',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide28',
    name: 'Nucleotide Test monomer for test 28',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM28',
    name: 'CHEM Test monomer for test 28',
  },
];

for (const monomerToCreate of monomersToCreate28) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`28. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from MOL V3000 in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from MOL V3000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to MOL V3000 and validate the result
     *      6. Load saved monomer from MOL V3000 as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.mol`,
      FileType.MOL,
      MolFileFormat.v3000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.mol`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate29 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid29',
    name: 'Amino Acid Test monomer for test 29',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar29',
    name: 'Sugar Test monomer for test 29',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base29',
    name: 'Base Test monomer for test 29',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate29',
    name: 'Phosphate Test monomer for test 29',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide29',
    name: 'Nucleotide Test monomer for test 29',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM29',
    name: 'CHEM Test monomer for test 29',
  },
];

for (const monomerToCreate of monomersToCreate29) {
  test(`29. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from SDF V2000 in Micro mode`, async () => {
    // Test fails due to issue: https://github.com/epam/Indigo/issues/3292
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from SDF V2000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to SDF V2000 and validate the result
     *      6. Load saved monomer from SDF V2000 as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `SDF-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.sdf`,
      FileType.SDF,
      SdfFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `SDF-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.sdf`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate30 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid30',
    name: 'Amino Acid Test monomer for test 30',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar30',
    name: 'Sugar Test monomer for test 30',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base30',
    name: 'Base Test monomer for test 30',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate30',
    name: 'Phosphate Test monomer for test 30',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide30',
    name: 'Nucleotide Test monomer for test 30',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM30',
    name: 'CHEM Test monomer for test 30',
  },
];

for (const monomerToCreate of monomersToCreate30) {
  test(`30. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from SDF V3000 in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from SDF V3000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to SDF V3000 and validate the result
     *      6. Load saved monomer from SDF V3000 as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `SDF-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.sdf`,
      FileType.SDF,
      SdfFileFormat.v3000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `SDF-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.sdf`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate31 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid31',
    name: 'Amino Acid Test monomer for test 31',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar31',
    name: 'Sugar Test monomer for test 31',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base31',
    name: 'Base Test monomer for test 31',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate31',
    name: 'Phosphate Test monomer for test 31',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide31',
    name: 'Nucleotide Test monomer for test 31',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM31',
    name: 'CHEM Test monomer for test 31',
  },
];

for (const monomerToCreate of monomersToCreate31) {
  test(`31. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from CML in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from CML in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to CML and validate the result
     *      6. Load saved monomer from CML as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `CML/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.cml`,
      FileType.CML,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `CML/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.cml`,
    );
    const monomer = getAbbreviationLocator(page, {
      name: monomerToCreate.code,
    }).first();
    await takeElementScreenshot(page, monomer, { padding: 50 });
  });
}

const monomersToCreate32 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid32',
    name: 'Amino Acid Test monomer for test 32',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar32',
    name: 'Sugar Test monomer for test 32',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base32',
    name: 'Base Test monomer for test 32',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate32',
    name: 'Phosphate Test monomer for test 32',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide32',
    name: 'Nucleotide Test monomer for test 32',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM32',
    name: 'CHEM Test monomer for test 32',
  },
];

for (const monomerToCreate of monomersToCreate32) {
  test(`32. Check that created ${monomerToCreate.description} monomer (expanded) can be saved to SVG in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved SVG in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to SVG and validate the result
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifySVGExport(page);
  });
}

const monomersToCreate33 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid33',
    name: 'Amino Acid Test monomer for test 33',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar33',
    name: 'Sugar Test monomer for test 33',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base33',
    name: 'Base Test monomer for test 33',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate33',
    name: 'Phosphate Test monomer for test 33',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide33',
    name: 'Nucleotide Test monomer for test 33',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM33',
    name: 'CHEM Test monomer for test 33',
  },
];

for (const monomerToCreate of monomersToCreate33) {
  test(`33. Check that created ${monomerToCreate.description} monomer (expanded) can be saved to PNG in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved PNG in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to PNG and validate the result
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyPNGExport(page);
  });
}

const monomersToCreate34 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid34',
    name: 'Amino Acid Test monomer for test 34',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar34',
    name: 'Sugar Test monomer for test 34',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base34',
    name: 'Base Test monomer for test 34',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate34',
    name: 'Phosphate Test monomer for test 34',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide34',
    name: 'Nucleotide Test monomer for test 34',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM34',
    name: 'CHEM Test monomer for test 34',
  },
];

for (const monomerToCreate of monomersToCreate34) {
  test(`34. Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from CDXML in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from CDXML in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Save it to CDXML and validate the result
     *      6. Load saved monomer from CDXML as New Project
     *      7. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });

    await verifyFileExport(
      page,
      `CDXML/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.cdxml`,
      FileType.CDXML,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `CDXML/Chromium-popup/Create-monomer/${monomerToCreate.description}-expected.cdxml`,
    );
    const monomer = getAbbreviationLocator(page, {
      name: monomerToCreate.code,
    }).first();
    await takeElementScreenshot(page, monomer, { padding: 50 });
  });
}

const monomersToCreate36 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid36',
    name: 'Amino Acid Test monomer for test 36',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar36',
    name: 'Sugar Test monomer for test 36',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base36',
    name: 'Base Test monomer for test 36',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate36',
    name: 'Phosphate Test monomer for test 36',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide36',
    name: 'Nucleotide Test monomer for test 36',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM36',
    name: 'CHEM Test monomer for test 36',
  },
];

for (const monomerToCreate of monomersToCreate36) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`36. Check that created ${monomerToCreate.description} monomer (collapesed) can be saved/opened to/from KET in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapesed) can be saved/opened to/from KET in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to KET and validate the result
     *      7. Load saved monomer from KET as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await verifyFileExport(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.ket`,
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.ket`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate37 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid37',
    name: 'Amino Acid Test monomer for test 37',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar37',
    name: 'Sugar Test monomer for test 37',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base37',
    name: 'Base Test monomer for test 37',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate37',
    name: 'Phosphate Test monomer for test 37',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide37',
    name: 'Nucleotide Test monomer for test 37',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM37',
    name: 'CHEM Test monomer for test 37',
  },
];

for (const monomerToCreate of monomersToCreate37) {
  test(`37. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from MOL V2000 in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from MOL V2000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to MOL V2000 and validate the result
     *      7. Load saved monomer from MOL V2000 as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await verifyFileExport(
      page,
      `Molfiles-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.mol`,
      FileType.MOL,
      MolFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `Molfiles-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.mol`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate38 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid38',
    name: 'Amino Acid Test monomer for test 38',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar38',
    name: 'Sugar Test monomer for test 38',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base38',
    name: 'Base Test monomer for test 38',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate38',
    name: 'Phosphate Test monomer for test 38',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide38',
    name: 'Nucleotide Test monomer for test 38',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM38',
    name: 'CHEM Test monomer for test 38',
  },
];

for (const monomerToCreate of monomersToCreate38) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`38. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from MOL V3000 in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from MOL V3000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to MOL V3000 and validate the result
     *      7. Load saved monomer from MOL V3000 as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await verifyFileExport(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.mol`,
      FileType.MOL,
      MolFileFormat.v3000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.mol`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate39 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid39',
    name: 'Amino Acid Test monomer for test 39',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar39',
    name: 'Sugar Test monomer for test 39',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base39',
    name: 'Base Test monomer for test 39',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate39',
    name: 'Phosphate Test monomer for test 39',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide39',
    name: 'Nucleotide Test monomer for test 39',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM39',
    name: 'CHEM Test monomer for test 39',
  },
];

for (const monomerToCreate of monomersToCreate39) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`39. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from SDF V2000 in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from SDF V2000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to SDF V2000 and validate the result
     *      7. Load saved monomer from SDF V2000 as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await verifyFileExport(
      page,
      `SDF-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.sdf`,
      FileType.SDF,
      SdfFileFormat.v2000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `SDF-V2000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.sdf`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate40 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid40',
    name: 'Amino Acid Test monomer for test 40',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar40',
    name: 'Sugar Test monomer for test 40',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base40',
    name: 'Base Test monomer for test 40',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate40',
    name: 'Phosphate Test monomer for test 40',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide40',
    name: 'Nucleotide Test monomer for test 40',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM40',
    name: 'CHEM Test monomer for test 40',
  },
];

for (const monomerToCreate of monomersToCreate40) {
  test(`40. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from SDF V3000 in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from SDF V3000 in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to SDF V3000 and validate the result
     *      7. Load saved monomer from SDF V3000 as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));

    await verifyFileExport(
      page,
      `SDF-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.sdf`,
      FileType.SDF,
      SdfFileFormat.v3000,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `SDF-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.sdf`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate41 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid41',
    name: 'Amino Acid Test monomer for test 41',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar41',
    name: 'Sugar Test monomer for test 41',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base41',
    name: 'Base Test monomer for test 41',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate41',
    name: 'Phosphate Test monomer for test 41',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide41',
    name: 'Nucleotide Test monomer for test 41',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM41',
    name: 'CHEM Test monomer for test 41',
  },
];

for (const monomerToCreate of monomersToCreate41) {
  // TODO: Test was skipped due to instability, need to be fixed in future
  test.skip(`41. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from CML in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from CML in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to CML and validate the result
     *      7. Load saved monomer from CML as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));

    await verifyFileExport(
      page,
      `CML/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.cml`,
      FileType.CML,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `CML/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.cml`,
    );
    await takeEditorScreenshot(page);
  });
}

const monomersToCreate42 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid42',
    name: 'Amino Acid Test monomer for test 42',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar42',
    name: 'Sugar Test monomer for test 42',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base42',
    name: 'Base Test monomer for test 42',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate42',
    name: 'Phosphate Test monomer for test 42',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide42',
    name: 'Nucleotide Test monomer for test 42',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM42',
    name: 'CHEM Test monomer for test 42',
  },
];

for (const monomerToCreate of monomersToCreate42) {
  test(`42. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved to SVG in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved SVG in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to SVG and validate the result
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));

    await verifySVGExport(page);
  });
}

const monomersToCreate43 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid43',
    name: 'Amino Acid Test monomer for test 43',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar43',
    name: 'Sugar Test monomer for test 43',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base43',
    name: 'Base Test monomer for test 43',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate43',
    name: 'Phosphate Test monomer for test 43',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide43',
    name: 'Nucleotide Test monomer for test 43',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM43',
    name: 'CHEM Test monomer for test 43',
  },
];

for (const monomerToCreate of monomersToCreate43) {
  test(`43. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved to PNG in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (collapsed) can be saved PNG in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to PNG and validate the result
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));

    await verifyPNGExport(page);
  });
}

const monomersToCreate44 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid44',
    name: 'Amino Acid Test monomer for test 44',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar44',
    name: 'Sugar Test monomer for test 44',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base44',
    name: 'Base Test monomer for test 44',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate44',
    name: 'Phosphate Test monomer for test 44',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide44',
    name: 'Nucleotide Test monomer for test 44',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM44',
    name: 'CHEM Test monomer for test 44',
  },
];

for (const monomerToCreate of monomersToCreate44) {
  test(`44. Check that created ${monomerToCreate.description} monomer (collapsed) can be saved/opened to/from CDXML in Micro mode`, async () => {
    // Screenshots are wrong because of bug: https://github.com/epam/ketcher/issues/7764
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer collapsed) can be saved/opened to/from CDXML in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Collapse it
     *      6. Save it to CDXML and validate the result
     *      7. Load saved monomer from CDXML as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    await verifyFileExport(
      page,
      `CDXML/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.cdxml`,
      FileType.CDXML,
    );
    await openFileAndAddToCanvasAsNewProject(
      page,
      `CDXML/Chromium-popup/Create-monomer/${monomerToCreate.description}-collapsed-expected.cdxml`,
    );
    const monomer = getAbbreviationLocator(page, {
      name: monomerToCreate.code,
    }).first();
    await takeElementScreenshot(page, monomer, { padding: 50 });
  });
}

const monomersToCreate46 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid46',
    name: 'Amino Acid Test monomer for test 46',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar46',
    name: 'Sugar Test monomer for test 46',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base46',
    name: 'Base Test monomer for test 46',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate46',
    name: 'Phosphate Test monomer for test 46',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide46',
    name: 'Nucleotide Test monomer for test 46',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM46',
    name: 'CHEM Test monomer for test 46',
  },
];

for (const monomerToCreate of monomersToCreate46) {
  test(`46. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from KET in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer can be saved/opened to/from KET in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macro mode
     *      6. Save it to KET and validate the result
     *      7. Load saved monomer from KET as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifyFileExport(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.ket`,
      FileType.KET,
    );
    await openFileAndAddToCanvasAsNewProjectMacro(
      page,
      `KET/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.ket`,
      MacroFileType.KetFormat,
    );
    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
      hideMonomerPreview: true,
    });
  });
}

const monomersToCreate47 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid47',
    name: 'Amino Acid Test monomer for test 47',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar47',
    name: 'Sugar Test monomer for test 47',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base47',
    name: 'Base Test monomer for test 47',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate47',
    name: 'Phosphate Test monomer for test 47',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide47',
    name: 'Nucleotide Test monomer for test 47',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM47',
    name: 'CHEM Test monomer for test 47',
  },
];

for (const monomerToCreate of monomersToCreate47) {
  test(`47. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from MOL V3000 in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer (expanded) can be saved/opened to/from MOL V3000 in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macro mode
     *      6. Save it to MOL V3000 and validate the result
     *      7. Load saved monomer from MOL V3000 as New Project
     *      8. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifyFileExport(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.mol`,
      FileType.MOL,
      MolFileFormat.v3000,
    );
    await openFileAndAddToCanvasAsNewProjectMacro(
      page,
      `Molfiles-V3000/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.mol`,
      MacroFileType.MOLv3000,
    );
    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
      hideMonomerPreview: true,
    });
  });
}

const monomersToCreate48 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid48',
    name: 'Amino Acid Test monomer for test 48',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide48',
    name: 'Nucleotide Test monomer for test 48',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
];

for (const monomerToCreate of monomersToCreate48) {
  test(`48. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from Sequence (1-letter-code) in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created Amino acid and Nucleotide monomer can be saved/opened to/from SDF V2000 in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Select and delete atom outside monomer
     *      6. Switch to Macro mode
     *      7. Save it to Sequence (1-letter-code) and validate the result
     *      8. Load saved monomer from Sequence (1-letter-code) as New Project
     *      9. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifyFileExport(
      page,
      `Sequence/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.seq`,
      FileType.SEQ,
      SequenceFileFormat.oneLetter,
    );

    if (monomerToCreate.type === MonomerType.AminoAcid) {
      await openFileAndAddToCanvasAsNewProjectMacro(
        page,
        `Sequence/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.seq`,
        [
          MacroFileType.Sequence,
          [SequenceMonomerType.Peptide, PeptideLetterCodeType.oneLetterCode],
        ],
      );
    }
    if (monomerToCreate.type === MonomerType.NucleotideMonomer) {
      await openFileAndAddToCanvasAsNewProjectMacro(
        page,
        `Sequence/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.seq`,
        [MacroFileType.Sequence, SequenceMonomerType.RNA],
      );
    }
    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
      hideMonomerPreview: true,
    });
  });
}

const monomersToCreate49 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid49',
    name: 'Amino Acid Test monomer for test 49',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
];

for (const monomerToCreate of monomersToCreate49) {
  test(`49. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from Sequence (3-letter-code) in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created Amino acid monomer can be saved/opened to/from Sequence (3-letter-code) in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Select and delete atom outside monomer
     *      6. Switch to Macro mode
     *      7. Save it to Sequence (3-letter-code) and validate the result
     *      8. Load saved monomer from Sequence (3-letter-code) as New Project
     *      9. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifyFileExport(
      page,
      `Sequence/Three-Letter/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.seq`,
      FileType.SEQ,
      SequenceFileFormat.threeLetter,
    );

    if (monomerToCreate.type === MonomerType.AminoAcid) {
      await openFileAndAddToCanvasAsNewProjectMacro(
        page,
        `Sequence/Three-Letter/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.seq`,
        [
          MacroFileType.Sequence,
          [SequenceMonomerType.Peptide, PeptideLetterCodeType.threeLetterCode],
        ],
      );
    }
    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
      hideMonomerPreview: true,
    });
  });
}

const monomersToCreate50 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid50',
    name: 'Amino Acid Test monomer for test 50',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide50',
    name: 'Nucleotide Test monomer for test 50',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
];

for (const monomerToCreate of monomersToCreate50) {
  test(`50. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from FASTA in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} can be saved/opened to/from FASTA in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Select and delete atom outside monomer
     *      6. Switch to Macro mode
     *      7. Save it to FASTA and validate the result
     *      8. Load saved monomer from FASTA as New Project
     *      9. Take screenshot to validate monomer got loaded
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifyFileExport(
      page,
      `FASTA/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.fasta`,
      FileType.FASTA,
    );

    if (monomerToCreate.type === MonomerType.AminoAcid) {
      await openFileAndAddToCanvasAsNewProjectMacro(
        page,
        `FASTA/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.fasta`,
        [MacroFileType.FASTA, SequenceMonomerType.Peptide],
      );
    }
    if (monomerToCreate.type === MonomerType.NucleotideMonomer) {
      await openFileAndAddToCanvasAsNewProjectMacro(
        page,
        `FASTA/Chromium-popup/Create-monomer/${monomerToCreate.description}-macro-expected.fasta`,
        [MacroFileType.FASTA, SequenceMonomerType.RNA],
      );
    }

    await takeEditorScreenshot(page, {
      hideMacromoleculeEditorScrollBars: true,
      hideMonomerPreview: true,
    });
  });
}

const monomersToCreate51 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid51',
    name: 'Amino Acid Test monomer for test 51',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar51',
    name: 'Sugar Test monomer for test 51',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base51',
    name: 'Base Test monomer for test 51',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate51',
    name: 'Phosphate Test monomer for test 51',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide51',
    name: 'Nucleotide Test monomer for test 51',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM51',
    name: 'CHEM Test monomer for test 51',
  },
];

for (const monomerToCreate of monomersToCreate51) {
  test(`51. Check that created ${monomerToCreate.description} monomer can not be saved to IDT in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer can not be saved to IDT in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Select and delete atom outside monomer
     *      6. Switch to Macro mode
     *      7. Save it to IDT
     *      8. Validate the error message shown on the screen: Convert error! Sequence saver: Cannot save...
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await CommonTopLeftToolbar(page).saveFile();
    await SaveStructureDialog(page).chooseFileFormat(
      MacromoleculesFileFormatType.IDT,
    );
    const errorMessage = await ErrorMessageDialog(page).getErrorMessage();
    expect(errorMessage).toContain('Convert error!');
    await ErrorMessageDialog(page).close();
    await SaveStructureDialog(page).cancel();
  });
}

const monomersToCreate52 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid52',
    name: 'Amino Acid Test monomer for test 52',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar52',
    name: 'Sugar Test monomer for test 52',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base52',
    name: 'Base Test monomer for test 52',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate52',
    name: 'Phosphate Test monomer for test 52',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide52',
    name: 'Nucleotide Test monomer for test 52',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM52',
    name: 'CHEM Test monomer for test 52',
  },
];

for (const monomerToCreate of monomersToCreate52) {
  test(`52. Check that created ${monomerToCreate.description} monomer can be saved to SVG Document in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer can be saved to SVG Document in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macro mode
     *      6. Verify export to SVG Document
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    await verifySVGExport(page);
  });
}

const monomersToCreate53 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid',
    name: 'Amino Acid Test monomer for test 53',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
    libraryCard: Peptide.AminoAcid,
    helm: 'PEPTIDE1{[AminoAcid]}$$$$V2.0',
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar',
    name: 'Sugar Test monomer for test 53',
    libraryCard: Sugar.Sugar,
    helm: 'RNA1{[Sugar]}$$$$V2.0',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base',
    name: 'Base Test monomer for test 53',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
    libraryCard: Base.Base,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate',
    name: 'Phosphate Test monomer for test 53',
    libraryCard: Phosphate.Phosphate,
    helm: 'RNA1{[Phosphate]}$$$$V2.0',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide',
    name: 'Nucleotide Test monomer for test 53',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
    libraryCard: Nucleotide.Nucleotide,
    helm: 'RNA1{[Nucleotide]}$$$$V2.0',
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM',
    name: 'CHEM Test monomer for test 53',
    libraryCard: Chem.CHEM,
    helm: 'CHEM1{[CHEM]}$$$$V2.0',
  },
];

test.describe('', () => {
  test.describe.configure({ mode: 'default' });

  for (const monomerToCreate of monomersToCreate53) {
    test(`53. Check that created ${monomerToCreate.description} monomer can be saved/opened to/from HELM in Macro mode`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7657
       * Description: Check that created ${monomerToCreate.description} monomer can be saved/opened to/from HELM in Macro mode
       *
       * Case:
       *      1. Open Molecules canvas
       *      2. Load molecule on canvas
       *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
       *      4. Create monomer with given attributes
       *      5. Select and delete atom outside monomer
       *      6. Switch to Macro mode
       *      7. Verify export to HELM
       *
       * Version 3.7
       */
      const errorTooltip = NotificationBannerOnMacro(page);

      await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
      await deselectAtomAndBonds(page, ['0']);

      await createMonomer(page, {
        ...monomerToCreate,
      });
      await erase(page, getAtomLocator(page, { atomId: 0 }), {
        clickFirst: true,
      });
      await resetZoomLevelToDefault(page);
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
      if (monomerToCreate.helm) {
        await verifyHELMExport(page, monomerToCreate.helm);
        if (await errorTooltip.isVisible()) {
          // closing error message (if appear): Some of the monomers do not have aliases in the HELM Core Library - they are exported using Ketcher aliases.
          await errorTooltip.close();
          await errorTooltip.waitForBecomeHidden();
        }

        await pasteFromClipboardAndOpenAsNewProjectMacro(
          page,
          MacroFileType.HELM,
          monomerToCreate.helm,
        );
        await takeEditorScreenshot(page, {
          hideMacromoleculeEditorScrollBars: true,
          hideMonomerPreview: true,
        });
      }
    });
  }
});

const monomersToCreate54 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid54',
    name: 'Amino Acid Test monomer for test 54',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar54',
    name: 'Sugar Test monomer for test 54',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base54',
    name: 'Base Test monomer for test 54',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate54',
    name: 'Phosphate Test monomer for test 54',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide54',
    name: 'Nucleotide Test monomer for test 54',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM54',
    name: 'CHEM Test monomer for test 54',
  },
];

for (const monomerToCreate of monomersToCreate54) {
  test(`54. Check that created ${monomerToCreate.description} can be deleted on canvas by Erase tool in Micro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer can be deleted on canvas by Erase tool in Micro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Deselect created monomer (testing explicitly deleting by clicking on monomer)
     *      6. Collapse created monomer
     *      7. Verify that monomer is present on canvas
     *      8. Select Erase tool
     *      9. Delete monomer by clicking on it
     *      10. Verify that monomer is deleted from canvas
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await collapseMonomer(page, getAtomLocator(page, { atomId: 2 }));
    const monomerOnMicro = getAbbreviationLocator(page, {
      name: monomerToCreate.code,
    });
    await expect(monomerOnMicro).toBeVisible();

    await erase(page, monomerOnMicro);
    await expect(monomerOnMicro).not.toBeVisible();
  });
}

const monomersToCreate55 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid55',
    name: 'Amino Acid Test monomer for test 55',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar55',
    name: 'Sugar Test monomer for test 55',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base55',
    name: 'Base Test monomer for test 55',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate55',
    name: 'Phosphate Test monomer for test 55',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide55',
    name: 'Nucleotide Test monomer for test 55',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM55',
    name: 'CHEM Test monomer for test 55',
  },
];

for (const monomerToCreate of monomersToCreate55) {
  test(`55. Check that created ${monomerToCreate.description} can be deleted on canvas by Erase tool in Macro mode`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} monomer can be deleted on canvas by Erase tool in Macro mode
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macro mode
     *      6. Verify that monomer is present on canvas
     *      7. Select Erase tool
     *      8. Delete monomer by clicking on it
     *      9. Verify that monomer is deleted from canvas
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
    const monomerOnMacro = getMonomerLocator(page, {
      monomerAlias: monomerToCreate.code,
    });
    await expect(monomerOnMacro).toBeVisible();

    await erase(page, monomerOnMacro);
    await expect(monomerOnMacro).not.toBeVisible();
  });
}

const monomersToCreate56 = [
  {
    description: '1. Amino Acid',
    type: MonomerType.AminoAcid,
    code: 'AminoAcid56',
    name: 'Amino Acid Test monomer for test 56',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '2. Sugar',
    type: MonomerType.Sugar,
    code: 'Sugar56',
    name: 'Sugar Test monomer for test 56',
  },
  {
    description: '3. Base',
    type: MonomerType.Base,
    code: 'Base56',
    name: 'Base Test monomer for test 56',
    naturalAnalogue: AminoAcidNaturalAnalogue.A,
  },
  {
    description: '4. Phosphate',
    type: MonomerType.Phosphate,
    code: 'Phosphate56',
    name: 'Phosphate Test monomer for test 56',
  },
  {
    description: '5. Nucleotide',
    type: MonomerType.NucleotideMonomer,
    code: 'Nucleotide56',
    name: 'Nucleotide Test monomer for test 56',
    naturalAnalogue: NucleotideNaturalAnalogue.A,
  },
  {
    description: '6. CHEM',
    type: MonomerType.CHEM,
    code: 'CHEM56',
    name: 'CHEM Test monomer for test 56',
  },
];

for (const monomerToCreate of monomersToCreate56) {
  test(`56. Check that created ${monomerToCreate.description} looks like ${monomerToCreate.description} in Macro mode (Flex->Snake->Sequence)`, async () => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7657
     * Description: Check that created ${monomerToCreate.description} looks like ${monomerToCreate.description} in Macro mode (Flex->Snake->Sequence)
     *
     * Case:
     *      1. Open Molecules canvas
     *      2. Load molecule on canvas
     *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
     *      4. Create monomer with given attributes
     *      5. Switch to Macro mode
     *      6. Select and delete atom outside monomer
     *      7. Verify that monomer is present on canvas
     *      8. Select Erase tool
     *      9. Delete monomer by clicking on it
     *      10. Verify that monomer is deleted from canvas
     *
     * Version 3.7
     */
    await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
    await deselectAtomAndBonds(page, ['0']);

    await createMonomer(page, {
      ...monomerToCreate,
    });
    await erase(page, getAtomLocator(page, { atomId: 0 }), {
      clickFirst: true,
    });
    await resetZoomLevelToDefault(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
    const monomerOnMacro = getMonomerLocator(page, {
      monomerAlias: monomerToCreate.code,
    });
    await takeElementScreenshot(page, monomerOnMacro);

    await MacromoleculesTopToolbar(page).selectLayoutModeTool(LayoutMode.Snake);
    await takeElementScreenshot(page, monomerOnMacro);

    await MacromoleculesTopToolbar(page).selectLayoutModeTool(
      LayoutMode.Sequence,
    );
    const monomerOnSequence = getSymbolLocator(page, {});
    await takeElementScreenshot(page, monomerOnSequence);
  });
}

const monomersConnectTo = [
  {
    description: 'Amino Acid (DACys)',
    monomer: Peptide.DACys,
    attachmentPoint: AttachmentPoint.R2,
  },
  {
    description: 'Sugar (5cGT)',
    monomer: Sugar._5cGT,
    attachmentPoint: AttachmentPoint.R2,
  },
  {
    description: 'Base (C)',
    monomer: Base.C,
    attachmentPoint: AttachmentPoint.R1,
  },
  {
    description: 'Phosphate (AmC6)',
    monomer: Phosphate.AmC6,
    attachmentPoint: AttachmentPoint.R2,
  },
  {
    description: 'Nucleotide (3Puro)',
    monomer: Nucleotide._3Puro,
    attachmentPoint: AttachmentPoint.R1,
  },
];

for (const monomerToCreate of monomersToCreate) {
  for (const monomerConnectTo of monomersConnectTo) {
    test(`57.1 Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode from library by center to center in Macro mode (Flex)`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7657
       * Description: Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode
       *              from library by center to center in Macro mode (Flex)
       *
       * Case:
       *      1. Open Molecules canvas
       *      2. Load molecule on canvas
       *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
       *      4. Create monomer with given attributes
       *      5. Select and delete atom outside monomer
       *      6. Switch to Macro mode - Flex layout
       *      7. Drag and drop ${monomerConnectTo.description} monomer from library to the canvas
       *      8. Connect both monomers by center to center
       *      9. Validate that connection is created correctly
       *
       * Version 3.7
       */
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
      if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
        await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
          x: 0,
          y: 0,
          fromCenter: true,
        });
      } else {
        await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
        await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
        await deselectAtomAndBonds(page, ['0']);

        await createMonomer(page, {
          ...monomerToCreate,
        });
        await erase(page, getAtomLocator(page, { atomId: 0 }), {
          clickFirst: true,
        });
      }
      await resetZoomLevelToDefault(page);
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
        LayoutMode.Flex,
      );
      const monomerOnMacro = getMonomerLocator(page, {
        monomerAlias: monomerToCreate.code,
      });
      await Library(page).dragMonomerOnCanvas(monomerConnectTo.monomer, {
        x: 100,
        y: 100,
      });
      const monomerConnectToOnMacro = getMonomerLocator(
        page,
        monomerConnectTo.monomer,
      );
      await bondTwoMonomers(page, monomerOnMacro, monomerConnectToOnMacro);
      const bondLocator = getBondLocator(page, {});
      expect(await bondLocator.count()).toEqual(1);
    });
  }
}

for (const monomerToCreate of monomersToCreate) {
  for (const monomerConnectTo of monomersConnectTo) {
    test(`57.2 Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode from library by center to center in Macro mode (Snake)`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7657
       * Description: Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode
       *              from library by center to center in Macro mode (Snake)
       *
       * Case:
       *      1. Open Molecules canvas
       *      2. Load molecule on canvas
       *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
       *      4. Create monomer with given attributes
       *      5. Select and delete atom outside monomer
       *      6. Switch to Macro mode - Snake layout
       *      7. Drag and drop ${monomerConnectTo.description} monomer from library to the canvas
       *      8. Connect both monomers by center to center
       *      9. Validate that connection is created correctly
       *
       * Version 3.7
       */
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
      if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
        await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
          x: 0,
          y: 0,
          fromCenter: true,
        });
      } else {
        await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
        await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
        await deselectAtomAndBonds(page, ['0']);

        await createMonomer(page, {
          ...monomerToCreate,
        });
        await erase(page, getAtomLocator(page, { atomId: 0 }), {
          clickFirst: true,
        });
      }
      await resetZoomLevelToDefault(page);
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
        LayoutMode.Snake,
      );
      const monomerOnMacro = getMonomerLocator(page, {
        monomerAlias: monomerToCreate.code,
      });
      await Library(page).dragMonomerOnCanvas(monomerConnectTo.monomer, {
        x: 100,
        y: 100,
      });
      const monomerConnectToOnMacro = getMonomerLocator(
        page,
        monomerConnectTo.monomer,
      );
      await bondTwoMonomers(page, monomerOnMacro, monomerConnectToOnMacro);
      const bondLocator = getBondLocator(page, {});
      expect(await bondLocator.count()).toEqual(1);
    });
  }
}

for (const monomerToCreate of monomersToCreate) {
  for (const monomerConnectTo of monomersConnectTo) {
    test(`58.1 Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode from library by center to center in Macro mode (Flex)`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7657
       * Description: Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode
       *              from library by center to center in Macro mode (Flex)
       *
       * Case:
       *      1. Open Molecules canvas
       *      2. Load molecule on canvas
       *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
       *      4. Create monomer with given attributes
       *      5. Select and delete atom outside monomer
       *      6. Switch to Macro mode - Flex layout
       *      7. Drag and drop ${monomerConnectTo.description} monomer from library to the canvas
       *      8. Connect both monomers by center to center
       *      9. Validate that connection is created correctly
       *
       * Version 3.7
       */
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
      if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
        await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
          x: 0,
          y: 0,
          fromCenter: true,
        });
      } else {
        await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
        await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
        await deselectAtomAndBonds(page, ['0']);

        await createMonomer(page, {
          ...monomerToCreate,
        });
        await erase(page, getAtomLocator(page, { atomId: 0 }), {
          clickFirst: true,
        });
      }
      await resetZoomLevelToDefault(page);
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
        LayoutMode.Flex,
      );
      const monomerOnMacro = getMonomerLocator(page, {
        monomerAlias: monomerToCreate.code,
      });
      await Library(page).dragMonomerOnCanvas(monomerConnectTo.monomer, {
        x: 100,
        y: 100,
      });
      const monomerConnectToOnMacro = getMonomerLocator(
        page,
        monomerConnectTo.monomer,
      );
      await bondTwoMonomers(
        page,
        monomerOnMacro,
        monomerConnectToOnMacro,
        AttachmentPoint.R1,
        monomerConnectTo.attachmentPoint,
      );
      const bondLocator = getBondLocator(page, {});
      expect(await bondLocator.count()).toEqual(1);
    });
  }
}

for (const monomerToCreate of monomersToCreate) {
  for (const monomerConnectTo of monomersConnectTo) {
    test(`58.2 Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode from library by center to center in Macro mode (Snake)`, async () => {
      /*
       * Test task: https://github.com/epam/ketcher/issues/7657
       * Description: Check that created ${monomerToCreate.description} can be connected to ${monomerConnectTo.description} in Macro mode
       *              from library by center to center in Macro mode (Snake)
       *
       * Case:
       *      1. Open Molecules canvas
       *      2. Load molecule on canvas
       *      3. Select whole molecule and deselect atoms/bonds that not needed for monomer
       *      4. Create monomer with given attributes
       *      5. Select and delete atom outside monomer
       *      6. Switch to Macro mode - Snake layout
       *      7. Drag and drop ${monomerConnectTo.description} monomer from library to the canvas
       *      8. Connect both monomers by center to center
       *      9. Validate that connection is created correctly
       *
       * Version 3.7
       */
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
      if (await Library(page).isMonomerExist(monomerToCreate.libraryCard)) {
        await Library(page).dragMonomerOnCanvas(monomerToCreate.libraryCard, {
          x: 0,
          y: 0,
          fromCenter: true,
        });
      } else {
        await CommonTopRightToolbar(page).turnOnMicromoleculesEditor();
        await pasteFromClipboardAndOpenAsNewProject(page, 'CCC');
        await deselectAtomAndBonds(page, ['0']);

        await createMonomer(page, {
          ...monomerToCreate,
        });
        await erase(page, getAtomLocator(page, { atomId: 0 }), {
          clickFirst: true,
        });
      }
      await resetZoomLevelToDefault(page);
      await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
        LayoutMode.Snake,
      );
      const monomerOnMacro = getMonomerLocator(page, {
        monomerAlias: monomerToCreate.code,
      });
      await Library(page).dragMonomerOnCanvas(monomerConnectTo.monomer, {
        x: 100,
        y: 100,
      });
      const monomerConnectToOnMacro = getMonomerLocator(
        page,
        monomerConnectTo.monomer,
      );
      await bondTwoMonomers(
        page,
        monomerOnMacro,
        monomerConnectToOnMacro,
        AttachmentPoint.R1,
        monomerConnectTo.attachmentPoint,
      );
      const bondLocator = getBondLocator(page, {});
      expect(await bondLocator.count()).toEqual(1);
    });
  }
}
