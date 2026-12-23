import { BondRenderer } from '../BondRenderer';
import type { Settings } from 'application/settings';
import { BondStereo } from 'domain/entities/CoreBond';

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

describe('BondRenderer.getStereoBondColor', () => {
  const getStereoBondColor = (
    stereo: BondStereo,
    beginStereoLabel: string | undefined,
    endStereoLabel: string | undefined,
    settings: Partial<Settings> | undefined,
  ) => {
    const bond = {
      stereo,
      firstAtom: { properties: { stereoLabel: beginStereoLabel } },
      secondAtom: { properties: { stereoLabel: endStereoLabel } },
    };
    const descriptor = Object.getOwnPropertyDescriptor(
      BondRenderer.prototype,
      'getStereoBondColor',
    );
    if (!descriptor?.value) {
      throw new Error('No method found for getStereoBondColor');
    }
    return descriptor.value.call({ bond, settings });
  };

  it('is the default color for a non-stereo bond regardless of settings', () => {
    expect(
      getStereoBondColor(BondStereo.None, '&1', undefined, {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'BondsOnly',
      }),
    ).toBe('#000');
  });

  it('uses a custom color for AND centers on a stereo bond', () => {
    expect(
      getStereoBondColor(BondStereo.Up, '&1', undefined, {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'BondsOnly',
      }),
    ).toBe('#123456');
  });

  it('uses a custom color for OR centers on a stereo bond', () => {
    expect(
      getStereoBondColor(BondStereo.Down, undefined, 'or1', {
        colorOfOrCenters: '#654321',
        colorStereogenicCenters: 'LabelsAndBonds',
      }),
    ).toBe('#654321');
  });

  it('uses a custom color for absolute centers on a stereo bond', () => {
    expect(
      getStereoBondColor(BondStereo.Up, 'abs', undefined, {
        colorOfAbsoluteCenters: '#abcdef',
        colorStereogenicCenters: 'BondsOnly',
      }),
    ).toBe('#abcdef');
  });

  it('falls back to the default color when colorStereogenicCenters is Off', () => {
    expect(
      getStereoBondColor(BondStereo.Up, '&1', undefined, {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'Off',
      }),
    ).toBe('#000');
  });

  it('falls back to the default color when colorStereogenicCenters is LabelsOnly', () => {
    expect(
      getStereoBondColor(BondStereo.Up, '&1', undefined, {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'LabelsOnly',
      }),
    ).toBe('#000');
  });

  it('is the default color when neither end atom carries a stereo label', () => {
    expect(
      getStereoBondColor(BondStereo.Up, undefined, undefined, {
        colorStereogenicCenters: 'BondsOnly',
      }),
    ).toBe('#000');
  });
});
