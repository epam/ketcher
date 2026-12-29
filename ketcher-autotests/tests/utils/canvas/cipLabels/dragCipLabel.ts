import { Page } from '@fixtures';
import { dragTo } from '@utils/clicks';
import { getCipLabelLocator } from './getCipLabelLocator';

/**
 * Drags the CIP label of an atom or bond with the Select tool, by the given
 * number of pixels from its centre.
 */
export async function dragCipLabel(
  page: Page,
  owner: Parameters<typeof getCipLabelLocator>[1],
  shift: { x: number; y: number },
) {
  const label = getCipLabelLocator(page, owner);
  const box = await label.boundingBox();
  if (!box) {
    throw new Error('The CIP label is not on the canvas');
  }

  await dragTo(page, label, {
    x: box.x + box.width / 2 + shift.x,
    y: box.y + box.height / 2 + shift.y,
  });
}
