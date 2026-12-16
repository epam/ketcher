/* eslint-disable no-magic-numbers */
/**
 * Browser smoke test for a production build of the example application.
 * It runs unchanged against every build approach - Vite (official), Rollup,
 * Webpack and SWC - through playwright.build-smoke.config.ts, which serves
 * the build named by BUILD_DIR. It is not part of the main E2E suite.
 *
 * Each test opens its own page (per-test page pattern) so that page errors
 * are recorded from the very first script the build loads.
 */
import { expect, Page, test } from '@fixtures';
import {
  getCanvasByMode,
  getSmiles,
  setMolecule,
  waitForPageInit,
} from '@utils';
import { IndigoFunctionsToolbar } from '@tests/pages/molecules/IndigoFunctionsToolbar';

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
});
