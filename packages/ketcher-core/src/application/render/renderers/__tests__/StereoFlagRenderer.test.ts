import { StereoFlagRenderer } from '../StereoFlagRenderer';
import { StereoFlag as StereoFlagEnum } from 'domain/entities/fragment';
import type { Settings } from 'application/settings';

function getFlagLabel(
  flagType: StereoFlagEnum,
  settings: Partial<Settings> | undefined,
) {
  const descriptor = Object.getOwnPropertyDescriptor(
    StereoFlagRenderer.prototype,
    'flagLabel',
  );
  if (!descriptor?.get) {
    throw new Error('No getter found for flagLabel');
  }
  return descriptor.get.call({ stereoFlag: { flagType }, settings });
}

function getShouldDisplayStereoFlag(settings: Partial<Settings> | undefined) {
  const descriptor = Object.getOwnPropertyDescriptor(
    StereoFlagRenderer.prototype,
    'shouldDisplayStereoFlag',
  );
  if (!descriptor?.value) {
    throw new Error('No method found for shouldDisplayStereoFlag');
  }
  return descriptor.value.call({ settings });
}

describe('StereoFlagRenderer.flagLabel', () => {
  it('uses the custom ABS label from settings', () => {
    expect(getFlagLabel(StereoFlagEnum.Abs, { absFlagLabel: 'Absolute' })).toBe(
      'Absolute',
    );
  });

  it('uses the custom AND label from settings', () => {
    expect(
      getFlagLabel(StereoFlagEnum.And, { andFlagLabel: 'AND custom' }),
    ).toBe('AND custom');
  });

  it('uses the custom OR label from settings', () => {
    expect(getFlagLabel(StereoFlagEnum.Or, { orFlagLabel: 'OR custom' })).toBe(
      'OR custom',
    );
  });

  it('uses the custom Mixed label from settings', () => {
    expect(
      getFlagLabel(StereoFlagEnum.Mixed, { mixedFlagLabel: 'Mixed custom' }),
    ).toBe('Mixed custom');
  });

  it('falls back to default labels with no settings', () => {
    expect(getFlagLabel(StereoFlagEnum.Abs, undefined)).toBe('ABS');
    expect(getFlagLabel(StereoFlagEnum.And, undefined)).toBe('AND Enantiomer');
    expect(getFlagLabel(StereoFlagEnum.Or, undefined)).toBe('OR Enantiomer');
    expect(getFlagLabel(StereoFlagEnum.Mixed, undefined)).toBe('Mixed');
  });
});

describe('StereoFlagRenderer.shouldDisplayStereoFlag', () => {
  it('is true by default with no settings', () => {
    expect(getShouldDisplayStereoFlag(undefined)).toBe(true);
  });

  it('is false when showStereoFlags is disabled', () => {
    expect(getShouldDisplayStereoFlag({ showStereoFlags: false })).toBe(false);
  });

  it('is false when ignoreChiralFlag is enabled, even if showStereoFlags is on', () => {
    expect(
      getShouldDisplayStereoFlag({
        showStereoFlags: true,
        ignoreChiralFlag: true,
      }),
    ).toBe(false);
  });
});
