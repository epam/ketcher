/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect } from '@fixtures';
import {
  openFileAndAddToCanvasMacro,
  waitForPageInit,
  layout,
  recognize,
  clickInTheMiddleOfTheCanvas,
} from '@utils';
import { selectAllStructuresOnCanvas } from '@utils/canvas/selectSelection';
import {
  FileType,
  verifyFileExport,
} from '@utils/files/receiveFileComparisonData';
import { RightToolbar } from '@tests/pages/molecules/RightToolbar';
import { Atom } from '@tests/pages/constants/atoms/atoms';
import { CommonTopRightToolbar } from '@tests/pages/common/CommonTopRightToolbar';
import { LayoutMode } from '@tests/pages/constants/macromoleculesTopToolbar/Constants';

test.describe('getKet', () => {
  test.beforeEach(async ({ page }) => {
    await waitForPageInit(page);
    await CommonTopRightToolbar(page).turnOnMacromoleculesEditor(
      LayoutMode.Flex,
    );
  });

  test('with two monomers bonded', async ({ page }) => {
    await openFileAndAddToCanvasMacro(page, 'KET/alanine-monomers-bonded.ket');
    await verifyFileExport(
      page,
      'KET/alanine-monomers-bonded-expected.ket',
      FileType.KET,
    );
  });

  test('Check that getSdf method returns a Molfile V3000-based SDF in macro mode (#12250)', async ({
    page,
  }) => {
    /**
     * Test case: #12250
     * Description: getSdf no longer throws in macromolecules mode; it returns
     * the structure as an MDL Molfile V3000 string, the same way getMolfile('v3000') does.
     */
    await openFileAndAddToCanvasMacro(page, 'KET/alanine-monomers-bonded.ket');
    await verifyFileExport(
      page,
      'SDF-V3000/alanine-monomers-bonded-expected.sdf',
      FileType.SDF,
    );
  });

  test('Check that layout method throws an Error: layout is not available in macro mode', async ({
    page,
  }) => {
    /**
     * Test case: #3531
     * Description: Layout method throws an Error: layout is not available in macro mode
     */

    let errorCaught = false;

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errorCaught = true;
      }
    });

    try {
      await layout(page);
    } catch {
      errorCaught = true;
    }

    if (!errorCaught) {
      throw new Error('Expected error was not thrown');
    }
    expect(errorCaught).toBe(true);
  });

  test('Check that recognize method throws an Error with invalid input', async ({
    page,
  }) => {
    /**
     * Test case: #3531
     * Description: Recognize method throws an Error with invalid input
     */

    let errorCaught = false;

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errorCaught = true;
      }
    });

    const invalidBlob = new Blob(['invalid data'], { type: 'image/png' });

    try {
      await recognize(page, invalidBlob);
    } catch {
      errorCaught = true;
    }

    if (!errorCaught) {
      throw new Error('Expected error was not thrown');
    }
    expect(errorCaught).toBe(true);
  });

  const formatsToTest = [
    'getSmiles',
    'getRxn',
    'getSmarts',
    'getCml',
    'getCDXml',
    'getCDX',
  ];

  test.describe('Check that certain methods throw an Error', () => {
    formatsToTest.forEach((format) => {
      test(`Check that ${format} method throws an Error`, async ({ page }) => {
        /**
         * Test case: #3531
         * Description: 'getSmiles','getRxn','getSmarts','getCml','getCDXml','getCDX', method throws an Error
         */

        await page.waitForFunction(() => (globalThis as any).ketcher);

        let errorCaught = false;

        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            errorCaught = true;
          }
        });

        try {
          await page.evaluate((fmt) => {
            const ketcher = (globalThis as any).ketcher as unknown as {
              [key: string]: () => Promise<any>;
            };
            if (typeof ketcher[fmt] !== 'function') {
              throw new TypeError(`${fmt} is not a function`);
            }
            return ketcher[fmt]();
          }, format);
        } catch {
          errorCaught = true;
        }

        if (!errorCaught) {
          throw new Error('Expected error was not thrown');
        }

        expect(errorCaught).toBe(true);
      });
    });
  });
});

test.describe('getKet', () => {
  test.beforeEach(async ({ page }) => {
    await waitForPageInit(page);
  });

  test('Check that getKet function return ket file with selection flags in Micro mode', async ({
    page,
  }) => {
    /* 
  Test case: https://github.com/epam/ketcher/issues/4238
  Description: getKet function return ket file with selection flags in Micro mode
  */
    const atomToolbar = RightToolbar(page);

    await atomToolbar.clickAtom(Atom.Hydrogen);
    await clickInTheMiddleOfTheCanvas(page);
    await selectAllStructuresOnCanvas(page);

    await verifyFileExport(
      page,
      'KET/selected-hydrogen-expected.ket',
      FileType.KET,
    );
  });
});
