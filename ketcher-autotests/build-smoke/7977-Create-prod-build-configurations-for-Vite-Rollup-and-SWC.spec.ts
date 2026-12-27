/* eslint-disable no-magic-numbers */
/**
 * Browser smoke test for a production build of the example application.
 * It runs unchanged against every build approach - Vite (official), Rollup,
 * Webpack, SWC, Rspack and Next.js (Turbopack) - through
 * playwright.build-smoke.config.ts, which serves the build named by
 * BUILD_DIR. It is not part of the main E2E suite.
 *
 * Each test opens its own page (per-test page pattern) so that page errors
 * are recorded from the very first script the build loads.
 */
import { expect, Page, test } from '@fixtures';
import {
  getCanvasByMode,
  getSmiles,
  setMolecule,
  waitForIndigoToLoad,
  waitForKetcherInit,
  waitForPageInit,
} from '@utils';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';
import { ClosableExamplePage } from '@tests/pages/common/ClosableExamplePage';

function recordPageErrors(page: Page): string[] {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return pageErrors;
}

test.describe('Production build of the example application', () => {
  test('Case 1 - Ketcher initializes and displays the editor without page errors', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: The built application starts in Chromium, initializes
     * Ketcher and shows the molecules editor canvas, with no uncaught errors.
     * Scenario:
     * 1. Open the application served from the build under test
     * 2. Wait until window.ketcher exists and the Indigo toolbar is enabled
     * 3. Verify that the molecules editor canvas is visible
     * 4. Verify that the page raised no uncaught errors
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);

    await waitForPageInit(page);

    await expect(getCanvasByMode(page, 'molecules')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('Case 2 - Aromatize runs in the Indigo WebAssembly worker', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: A real Indigo operation succeeds: the Aromatize command is
     * sent to the Indigo worker, which runs it in WebAssembly. Lower-case
     * (aromatic) atoms in the SMILES can only come from Indigo.
     * Scenario:
     * 1. Open the application served from the build under test
     * 2. Load Kekulé benzene (C1=CC=CC=C1) through the Ketcher API
     * 3. Verify that the SMILES is Kekulé
     * 4. Click Aromatize on the Indigo functions toolbar
     * 5. Verify that the SMILES is aromatic benzene (c1ccccc1)
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);
    await waitForPageInit(page);

    await setMolecule(page, 'C1=CC=CC=C1');
    await expect.poll(() => getSmiles(page)).toBe('C1C=CC=CC=1');

    await IndigoFunctionsToolbar(page).aromatize();

    await expect.poll(() => getSmiles(page)).toBe('c1ccccc1');
    expect(pageErrors).toEqual([]);
  });

  test('Case 3 - The Indigo worker and WebAssembly module are served', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: The build emitted the Indigo worker and its .wasm file
     * where the code looks for them: the worker starts, and the .wasm is
     * fetched with HTTP 200 and the application/wasm content type that
     * WebAssembly streaming compilation requires.
     * Scenario:
     * 1. Record started workers and .wasm responses
     * 2. Open the application served from the build under test
     * 3. Verify that a worker was started from this origin
     * 4. Verify that the Indigo .wasm file was served successfully
     *
     * Version 3.23.0
     */
    const workerUrls: string[] = [];
    const wasmResponses: { url: string; status: number; type?: string }[] = [];
    page.on('worker', (worker) => workerUrls.push(worker.url()));
    page.context().on('response', (response) => {
      if (new URL(response.url()).pathname.endsWith('.wasm')) {
        wasmResponses.push({
          url: response.url(),
          status: response.status(),
          type: response.headers()['content-type'],
        });
      }
    });

    await waitForPageInit(page);

    const origin = new URL(page.url()).origin;
    expect(workerUrls.some((url) => url.startsWith(origin))).toBe(true);
    await expect.poll(() => wasmResponses.length).toBeGreaterThan(0);
    expect(wasmResponses).toEqual(
      wasmResponses.map((response) => ({
        ...response,
        status: 200,
        type: 'application/wasm',
      })),
    );
  });

  test('Case 4 - PNG and SVG images are rendered by Indigo in the worker', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: ketcher.generateImage sends the structure to the Indigo
     * worker, whose render call needs the WebAssembly module and its
     * rendering code. A bundler that drops or misplaces part of it fails
     * here even when Aromatize works.
     * Scenario:
     * 1. Open the application served from the build under test
     * 2. Generate a PNG image of benzene through the Ketcher API
     * 3. Verify that it is an image/png blob that starts with the PNG signature
     * 4. Generate an SVG image of benzene through the Ketcher API
     * 5. Verify that it is an image/svg+xml blob that contains an <svg> element
     * 6. Verify that the page raised no uncaught errors
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);
    await waitForPageInit(page);

    const png = await page.evaluate(async () => {
      const blob = await globalThis.window.ketcher.generateImage('c1ccccc1', {
        outputFormat: 'png',
      });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { type: blob.type, signature: Array.from(bytes.subarray(0, 8)) };
    });
    expect(png).toEqual({
      type: 'image/png',
      signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    });

    const svg = await page.evaluate(async () => {
      const blob = await globalThis.window.ketcher.generateImage('c1ccccc1', {
        outputFormat: 'svg',
      });
      return { type: blob.type, text: await blob.text() };
    });
    expect(svg.type).toBe('image/svg+xml');
    expect(svg.text).toContain('<svg');
    expect(pageErrors).toEqual([]);
  });

  test('Case 5 - The popup page starts Ketcher inside a dialog', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: The popup.html entry, built as its own bundle, starts
     * Ketcher inside a MUI dialog and loads Indigo.
     * Scenario:
     * 1. Open /popup served from the build under test
     * 2. Wait until window.ketcher exists and the Indigo toolbar is enabled
     * 3. Verify that the molecules editor canvas is visible
     * 4. Verify that the page raised no uncaught errors
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);

    await page.goto('/popup');
    await waitForKetcherInit(page);
    await waitForIndigoToLoad(page);

    await expect(getCanvasByMode(page, 'molecules')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('Case 6 - The duo page starts two editors, each with Indigo', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: The duo.html entry mounts two Editor instances on one
     * page, each with its own struct service and Indigo worker.
     * Scenario:
     * 1. Open /duo served from the build under test
     * 2. Wait until window.ketcher exists
     * 3. Verify that two molecules editor canvases are visible
     * 4. Verify that the Aromatize button of each editor gets enabled
     * 5. Verify that the page raised no uncaught errors
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);

    await page.goto('/duo');
    await waitForKetcherInit(page);

    const canvases = getCanvasByMode(page, 'molecules');
    await expect(canvases).toHaveCount(2);
    await expect(canvases.nth(0)).toBeVisible();
    await expect(canvases.nth(1)).toBeVisible();

    const { aromatizeButton } = IndigoFunctionsToolbar(page);
    await expect(aromatizeButton).toHaveCount(2);
    await expect(aromatizeButton.nth(0)).toBeEnabled({ timeout: 20_000 });
    await expect(aromatizeButton.nth(1)).toBeEnabled({ timeout: 20_000 });
    expect(pageErrors).toEqual([]);
  });

  test('Case 7 - The closable page mounts Ketcher again after it was hidden', async ({
    page,
  }) => {
    /*
     * Test task: https://github.com/epam/ketcher/issues/7977
     * Description: The closable.html entry mounts the Editor on demand and
     * unmounts it on Hide. A second mount must start a working Indigo again.
     * Scenario:
     * 1. Open /closable served from the build under test
     * 2. Click Show molecule and wait for Ketcher and Indigo
     * 3. Verify that the preset molecule (12 atoms) is on the canvas
     * 4. Click Hide and verify that the editor canvas is gone
     * 5. Click Show empty and wait for the new Ketcher instance and Indigo
     * 6. Load Kekulé benzene and click Aromatize
     * 7. Verify that the SMILES is aromatic benzene (c1ccccc1)
     * 8. Verify that the page raised no uncaught errors
     *
     * Version 3.23.0
     */
    const pageErrors = recordPageErrors(page);
    const closablePage = ClosableExamplePage(page);

    await page.goto('/closable');
    await closablePage.showMolecule();
    await waitForKetcherInit(page);
    await waitForIndigoToLoad(page);
    // Read the atoms from the editor, not through Indigo: the page's onInit
    // does not await setMolecule, and an Indigo call sent while its convert
    // is still pending never gets a reply.
    await expect
      .poll(() =>
        page.evaluate(
          () => globalThis.window.ketcher.editor.struct().atoms.size,
        ),
      )
      .toBe(12);

    await closablePage.hide();
    await expect(getCanvasByMode(page, 'molecules')).toHaveCount(0);

    // The unmounted instance stays on window.ketcher until the next onInit
    // replaces it. Clear it, so that waiting for init waits for the new one.
    await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis.window as any).ketcher = undefined;
    });
    await closablePage.showEmpty();
    await waitForKetcherInit(page);
    await waitForIndigoToLoad(page);

    await setMolecule(page, 'C1=CC=CC=C1');
    await IndigoFunctionsToolbar(page).aromatize();
    await expect.poll(() => getSmiles(page)).toBe('c1ccccc1');
    expect(pageErrors).toEqual([]);
  });
});
