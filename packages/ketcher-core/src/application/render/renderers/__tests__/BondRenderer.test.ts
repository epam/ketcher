import { BondRenderer } from '../BondRenderer';
import type { Settings } from 'application/settings';

function getBondGeometry(settings: Partial<Settings> | undefined) {
  const descriptor = Object.getOwnPropertyDescriptor(
    BondRenderer.prototype,
    'bondGeometry',
  );
  if (!descriptor?.get) {
    throw new Error('No getter found for bondGeometry');
  }
  return descriptor.get.call({ settings });
}

describe('BondRenderer.bondGeometry', () => {
  it('converts each geometry setting to pixels the same way molecules mode does', () => {
    // bondSpacing is a percentage of bondLength (here 15% of 40px = 6px),
    // matching the default settings' molecules-mode result exactly.
    expect(
      getBondGeometry({
        bondThickness: 3,
        bondThicknessUnit: 'px',
        stereoBondWidth: 7,
        stereoBondWidthUnit: 'px',
        bondSpacing: 15,
        bondLength: 40,
        bondLengthUnit: 'px',
        hashSpacing: 2,
        hashSpacingUnit: 'px',
      }),
    ).toEqual({
      bondWidth: 3,
      stereoBondWidth: 7,
      bondSpace: 6,
      hashSpacing: 2,
    });
  });

  it('converts non-px units to pixels, unlike a raw passthrough', () => {
    expect(
      getBondGeometry({
        bondThickness: 1,
        bondThicknessUnit: 'pt',
        stereoBondWidth: 1,
        stereoBondWidthUnit: 'inch',
        bondSpacing: 50,
        bondLength: 1,
        bondLengthUnit: 'cm',
        hashSpacing: 1,
        hashSpacingUnit: 'pt',
      }),
    ).toEqual({
      bondWidth: 1.333,
      stereoBondWidth: 96,
      bondSpace: 18.8975,
      hashSpacing: 1.3,
    });
  });

  it('is empty with no settings, so path renderers fall back to their own constants', () => {
    expect(getBondGeometry(undefined)).toEqual({});
  });
});
