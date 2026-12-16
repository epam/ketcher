import { Page } from '@playwright/test';
import { getAtomLocator } from '@utils/canvas/atoms/getAtomLocator/getAtomLocator';
import { getBondLocator } from '@utils/macromolecules/polymerBond';
import { CommonLeftToolbar } from '@tests/pages/common/CommonLeftToolbar';
import { MicroBondTool } from '@tests/pages/constants/bondSelectionTool/Constants';
import { waitForRender } from '@utils/common/loaders/waitForRender';

/**
 * Bonds two atoms by drawing a bond between them.
 * @param page - The Playwright Page object
 * @param fromAtomId - The atom ID to start the bond from
 * @param toAtomId - The atom ID to end the bond at
 * @param bondType - The type of bond to draw (default: Single)
 * @returns The locator for the created bond
 */
export async function bondTwoAtoms(
  page: Page,
  fromAtomId: number,
  toAtomId: number,
  bondType: MicroBondTool = MicroBondTool.Single,
) {
  await CommonLeftToolbar(page).bondTool(bondType);
  await getAtomLocator(page, { atomId: fromAtomId }).hover({ force: true });
  await page.mouse.down();
  await getAtomLocator(page, { atomId: toAtomId }).hover({ force: true });
  await waitForRender(page, async () => {
    await page.mouse.up();
  });

  return getBondLocator(page, { fromAtomId, toAtomId });
}
