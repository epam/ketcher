import { StereoLabel } from 'domain/entities/atom';

const STEREO_LABEL_MIN_OPACITY = 0.3;

interface StereoLabelFadeSettings {
  autoFadeOfStereoLabels: boolean | undefined;
  colorStereogenicCenters: string | undefined;
}

/**
Shared by micro mode's `getStereoAtomOpacity` (reatom.ts) and macro's
`AtomRenderer.getStereoLabelOpacity`: AND/OR stereo labels fade by their
enhanced-stereo group number when `autoFadeOfStereoLabels` is on. ABS
labels and disabled stereo-center coloring are never faded. Takes the two
settings fields directly rather than micro's `RenderOptions` or macro's
`Settings`, since those two option shapes otherwise have nothing in common
here.
*/
export function getStereoLabelOpacity(
  stereoLabel: string | null | undefined,
  settings: StereoLabelFadeSettings,
): number {
  if (!stereoLabel || !settings.autoFadeOfStereoLabels) {
    return 1;
  }

  const stereoLabelType = stereoLabel.match(/\D+/g)?.[0] ?? '';

  if (
    stereoLabelType === StereoLabel.Abs ||
    settings.colorStereogenicCenters === 'Off' ||
    settings.colorStereogenicCenters === 'BondsOnly'
  ) {
    return 1;
  }

  const stereoLabelNumber = Number(stereoLabel.replace(stereoLabelType, ''));

  return Math.max(1 - (stereoLabelNumber - 1) / 10, STEREO_LABEL_MIN_OPACITY);
}
