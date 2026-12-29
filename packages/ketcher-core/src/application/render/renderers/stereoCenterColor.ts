import { StereoLabel } from 'domain/entities/atom';
import { DEFAULT_SETTINGS, type Settings } from 'application/settings';

/**
Maps a stereo label's type letters (AND/OR/ABS, matched from a property like
`'and1'`/`'abs'`) to the settings-configured color for that stereo-center
kind, falling back to this module's own default when no setting overrides
it, or `undefined` when the type matches none of the three. Shared by
`AtomRenderer.getStereoLabelColor` and `BondRenderer.getStereoBondColor`,
which only differ in which `colorStereogenicCenters` modes gate the lookup
and what color they fall back to when it returns `undefined`.

Not part of `utilities/SettingsManager`: `domain/entities/atom.ts` (home of
`StereoLabel`) already imports `SettingsManager` from `utilities`, so
`SettingsManager` importing `StereoLabel` back would be a circular import
between `utilities` and `domain/entities/atom`, which `ketcher-core`'s
`dpdm` check (`npm run test:circ`) rejects.
*/
export function getStereoCenterColor(
  stereoLabelType: string | undefined,
  settings: Settings | undefined,
): string | undefined {
  switch (stereoLabelType) {
    case StereoLabel.And: {
      return settings?.colorOfAndCenters ?? DEFAULT_SETTINGS.colorOfAndCenters;
    }
    case StereoLabel.Or: {
      return settings?.colorOfOrCenters ?? DEFAULT_SETTINGS.colorOfOrCenters;
    }
    case StereoLabel.Abs: {
      return (
        settings?.colorOfAbsoluteCenters ??
        DEFAULT_SETTINGS.colorOfAbsoluteCenters
      );
    }
    default: {
      return undefined;
    }
  }
}
