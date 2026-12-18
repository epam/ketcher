import { Page, Locator } from '@fixtures';

/**
 * Locates the enhanced-stereo label, &n, orn or abs, drawn for one atom in
 * the Molecules editor. It is a line of the atom's annotation text until it
 * is moved, and its own text element after that.
 */
export function getEnhancedStereoLabelLocator(
  page: Page,
  owner: { atomId: number },
): Locator {
  return page
    .locator(`[data-testid="stereo-label"][data-atom-id="${owner.atomId}"]`)
    .filter({ visible: true });
}
