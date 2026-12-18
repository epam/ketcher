import { StereoLabel } from 'domain/entities/atom';
import type { Settings } from 'application/settings';

const DEFAULT_AND_CENTER_COLOR = '#0000cd';
const DEFAULT_OR_CENTER_COLOR = '#228b22';
const DEFAULT_ABSOLUTE_CENTER_COLOR = '#ff0000';

/**
Maps a stereo label's type letters (AND/OR/ABS, matched from a property like
`'and1'`/`'abs'`) to the settings-configured color for that stereo-center
kind, falling back to this module's own default when no setting overrides
it, or `undefined` when the type matches none of the three. Shared by
`AtomRenderer.getStereoLabelColor` and `BondRenderer.getStereoBondColor`,
which only differ in which `colorStereogenicCenters` modes gate the lookup
and what color they fall back to when it returns `undefined`.
*/
export function getStereoCenterColor(
  stereoLabelType: string | undefined,
  settings: Settings | undefined,
): string | undefined {
  switch (stereoLabelType) {
    case StereoLabel.And: {
      return settings?.colorOfAndCenters ?? DEFAULT_AND_CENTER_COLOR;
    }
    case StereoLabel.Or: {
      return settings?.colorOfOrCenters ?? DEFAULT_OR_CENTER_COLOR;
    }
    case StereoLabel.Abs: {
      return settings?.colorOfAbsoluteCenters ?? DEFAULT_ABSOLUTE_CENTER_COLOR;
    }
    default: {
      return undefined;
    }
  }
}
