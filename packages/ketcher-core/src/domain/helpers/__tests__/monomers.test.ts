import type { IRnaPreset } from 'application/editor/tools/Tool';
import { Peptide } from 'domain/entities/Peptide';
import { Struct } from 'domain/entities/struct';
import type { MonomerItemType } from 'domain/types';
import { NO_NATURAL_ANALOGUE } from 'domain/constants/monomers';
import {
  isMonomerItemModification,
  isNaturalMonomerItem,
  isNaturalRnaPreset,
  libraryItemHasR1AttachmentPoint,
} from '../monomers';

const buildMonomerItem = (
  label: string,
  props: Partial<MonomerItemType['props']>,
): MonomerItemType => ({
  label,
  struct: new Struct(),
  props: {
    MonomerNaturalAnalogCode: '',
    MonomerName: label,
    Name: label,
    ...props,
  },
});

describe('libraryItemHasR1AttachmentPoint', () => {
  const presetWithCaps = (caps: object): IRnaPreset =>
    ({ sugar: { props: { MonomerCaps: caps } } }) as unknown as IRnaPreset;

  it('requires an own, truthy cap on RNA presets', () => {
    expect(libraryItemHasR1AttachmentPoint(presetWithCaps({ R1: 'H' }))).toBe(
      true,
    );
    expect(libraryItemHasR1AttachmentPoint(presetWithCaps({ R1: '' }))).toBe(
      false,
    );
    expect(
      libraryItemHasR1AttachmentPoint(
        presetWithCaps(Object.create({ R1: 'H' })),
      ),
    ).toBe(false);
    expect(libraryItemHasR1AttachmentPoint(presetWithCaps({}))).toBe(false);
  });
});

describe('isMonomerItemModification', () => {
  it.each([
    [
      'a natural monomer (label matches its natural analogue)',
      buildMonomerItem('D', { MonomerNaturalAnalogCode: 'D' }),
      false,
    ],
    [
      'a modified monomer (label differs from its natural analogue)',
      buildMonomerItem('Cit', { MonomerNaturalAnalogCode: 'R' }),
      true,
    ],
    [
      'an R-group-variant monomer (trailing "*" of the natural analogue)',
      buildMonomerItem('D*', { MonomerNaturalAnalogCode: 'D' }),
      false,
    ],
  ])(
    '%s: matches the live BaseMonomer.isModification getter',
    (_, monomerItem, expected) => {
      const peptide = new Peptide(monomerItem);

      expect(peptide.isModification).toBe(expected);
      expect(
        isMonomerItemModification(peptide.label, peptide.monomerItem.props),
      ).toBe(expected);
    },
  );
});

describe('isNaturalMonomerItem', () => {
  it.each([
    ['peptide', buildMonomerItem('D', { MonomerNaturalAnalogCode: 'D' }), true],
    ['sugar', buildMonomerItem('R', { MonomerNaturalAnalogCode: 'R' }), true],
    ['base', buildMonomerItem('A', { MonomerNaturalAnalogCode: 'A' }), true],
    [
      'phosphate',
      buildMonomerItem('P', { MonomerNaturalAnalogCode: 'P' }),
      true,
    ],
    [
      'a modification (has a natural analogue, but is not it)',
      buildMonomerItem('Cit', { MonomerNaturalAnalogCode: 'R' }),
      false,
    ],
    [
      'a monomer with no natural analogue at all',
      buildMonomerItem('X', { MonomerNaturalAnalogCode: NO_NATURAL_ANALOGUE }),
      false,
    ],
  ])('%s: %s', (_class, monomerItem, expected) => {
    expect(isNaturalMonomerItem(monomerItem)).toBe(expected);
  });
});

describe('isNaturalRnaPreset', () => {
  const naturalSugar = buildMonomerItem('R', { MonomerNaturalAnalogCode: 'R' });
  const naturalBase = buildMonomerItem('A', { MonomerNaturalAnalogCode: 'A' });
  const naturalPhosphate = buildMonomerItem('P', {
    MonomerNaturalAnalogCode: 'P',
  });
  const modifiedBase = buildMonomerItem('Cit', {
    MonomerNaturalAnalogCode: 'R',
  });

  it('is natural when every present member monomer is natural', () => {
    const preset: IRnaPreset = {
      sugar: naturalSugar,
      base: naturalBase,
      phosphate: naturalPhosphate,
    };

    expect(isNaturalRnaPreset(preset)).toBe(true);
  });

  it('is not natural when one member monomer is a modification', () => {
    const preset: IRnaPreset = {
      sugar: naturalSugar,
      base: modifiedBase,
      phosphate: naturalPhosphate,
    };

    expect(isNaturalRnaPreset(preset)).toBe(false);
  });
});
