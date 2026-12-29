import { Page, Locator } from '@fixtures';

type CipLabelOwner = { atomId: number } | { bondId: number };

/**
 * Locates the CIP stereo label, (R)/(S) or (E)/(Z), drawn for one atom or
 * bond in the Molecules editor.
 */
export function getCipLabelLocator(page: Page, owner: CipLabelOwner): Locator {
  const ownerAttribute =
    'atomId' in owner
      ? `[data-atom-id="${owner.atomId}"]`
      : `[data-bond-id="${owner.bondId}"]`;

  return page
    .locator(`[data-testid="cip-label"]${ownerAttribute}`)
    .filter({ visible: true });
}
