import { Page } from '@fixtures';
import { dragTo } from '@utils/clicks';
import { getEnhancedStereoLabelLocator } from './getEnhancedStereoLabelLocator';

/**
 * Drags the enhanced-stereo label of an atom with the Select tool, by the
 * given number of pixels from its centre.
 */
export async function dragEnhancedStereoLabel(
  page: Page,
  owner: { atomId: number },
  shift: { x: number; y: number },
) {
  const label = getEnhancedStereoLabelLocator(page, owner);
  const box = await label.boundingBox();
  if (!box) {
    throw new Error('The enhanced-stereo label is not on the canvas');
  }

  await dragTo(page, label, {
    x: box.x + box.width / 2 + shift.x,
    y: box.y + box.height / 2 + shift.y,
  });
}
