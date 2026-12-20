import {
  buildAssignedAttachmentPointsMap,
  getEditAllInstancesInitialValues,
  getEditInstanceInitialValues,
  getLibraryEditInitialValues,
  getNormalizedLeavingAtomPosition,
} from './MonomerCreationWizard.utils';
import {
  AttachmentPointName,
  type BaseMonomer,
  KetMonomerClass,
  Vec2,
} from 'ketcher-core';
import { WizardState } from './MonomerCreationWizard.types';

const createMonomer = (
  props: BaseMonomer['monomerItem']['props'],
  label = props.MonomerCode ?? 'T',
) =>
  ({
    monomerItem: {
      label,
      props,
    },
  }) as BaseMonomer;

describe('getEditInstanceInitialValues', () => {
  it('loads amino acid fields for Edit Instance with copies for user-editable aliases', () => {
    const values = getEditInstanceInitialValues(
      createMonomer(
        {
          MonomerClass: KetMonomerClass.AminoAcid,
          MonomerName: 'C',
          Name: 'Cysteine',
          MonomerFullName: 'Cysteine',
          MonomerNaturalAnalogCode: 'C',
          aliasHELM: 'C',
          aliasBILN: 'C',
          aliasAxoLabs: 'IgnoredAxoLabs',
          idtAliases: {
            base: 'IgnoredIDT',
          },
          modificationTypes: ['Natural amino acid'],
        },
        'C',
      ),
    );

    expect(values).toEqual({
      type: KetMonomerClass.AminoAcid,
      symbol: 'C_Copy',
      name: 'Cysteine_Copy',
      naturalAnalogue: 'C',
      aliasHELM: 'C_Copy',
      aliasBILN: 'C_Copy',
      editMode: 'instance',
      originalType: KetMonomerClass.AminoAcid,
      originalSymbol: 'C',
    });
  });

  it('does not load natural analogue, AxoLabs alias, or modification types for a phosphate', () => {
    const values = getEditInstanceInitialValues(
      createMonomer(
        {
          MonomerClass: KetMonomerClass.Phosphate,
          MonomerName: 'sP',
          Name: 'Phosporothioate',
          MonomerFullName: 'Phosporothioate',
          MonomerNaturalAnalogCode: 'P',
          aliasHELM: 'sp',
          aliasBILN: 'sp',
          aliasAxoLabs: 'sp',
        },
        'sP',
      ),
    );

    expect(values).toEqual({
      type: KetMonomerClass.Phosphate,
      symbol: 'sP_Copy',
      name: 'Phosporothioate_Copy',
      naturalAnalogue: '',
      aliasHELM: 'sp_Copy',
      aliasBILN: '',
      editMode: 'instance',
      originalType: KetMonomerClass.Phosphate,
      originalSymbol: 'sP',
    });
  });
});

describe('library editing initial values', () => {
  const item = createMonomer({
    id: 'original',
    Name: 'Cysteine',
    MonomerClass: KetMonomerClass.AminoAcid,
    MonomerCode: 'C',
    MonomerName: 'C',
    MonomerFullName: 'Cysteine',
    MonomerNaturalAnalogCode: 'C',
    aliasHELM: 'C',
    aliasBILN: 'C',
    modificationTypes: ['Natural amino acid'],
    aliasAxoLabs: 'custom-axo',
    idtAliases: { base: 'custom-idt' },
  }).monomerItem;

  it('preserves original properties and identity instead of creating a copy', () => {
    const values = getLibraryEditInitialValues(item);

    expect(values).toMatchObject({
      symbol: 'C',
      name: 'Cysteine',
      aliasHELM: 'C',
      aliasBILN: 'C',
      modificationTypes: ['Natural amino acid'],
      libraryOnly: true,
    });
    expect(values.originalMonomerItem).toBe(item);
    expect(values.modificationTypes).not.toBe(item.props.modificationTypes);
  });

  it('duplicates library items with suffixed fields, no original identity or modification types', () => {
    const values = getEditInstanceInitialValues(item);

    expect(values).toMatchObject({
      symbol: 'C_Copy',
      name: 'Cysteine_Copy',
      aliasHELM: 'C_Copy',
      aliasBILN: 'C_Copy',
    });
    expect(values).not.toHaveProperty('originalMonomerItem');
    expect(values).not.toHaveProperty('modificationTypes');
    expect(values).not.toHaveProperty('aliasAxoLabs');
    expect(values).not.toHaveProperty('idtAliases');
  });
});

describe('getEditAllInstancesInitialValues', () => {
  it('loads existing monomer fields unchanged without AxoLabs or IDT aliases', () => {
    const values = getEditAllInstancesInitialValues(
      createMonomer({
        MonomerClass: KetMonomerClass.AminoAcid,
        MonomerCode: 'C',
        MonomerName: 'Cysteine',
        Name: 'Cysteine',
        MonomerNaturalAnalogCode: 'C',
        aliasHELM: 'C',
        aliasBILN: 'C',
        aliasAxoLabs: 'IgnoredAxoLabs',
        idtAliases: {
          base: 'IgnoredIDT',
        },
      }),
    );

    expect(values).toEqual({
      type: KetMonomerClass.AminoAcid,
      symbol: 'C_Copy',
      name: 'Cysteine_Copy',
      naturalAnalogue: 'C',
      aliasHELM: 'C_Copy',
      aliasBILN: 'C_Copy',
      editMode: 'all',
      originalType: KetMonomerClass.AminoAcid,
      originalSymbol: 'C',
    });
  });

  it('collects required attachment points when an RNA component participates in presets', () => {
    const values = getEditAllInstancesInitialValues(
      createMonomer(
        {
          MonomerClass: KetMonomerClass.Sugar,
          MonomerCode: 'R',
          MonomerName: 'Ribose',
          Name: 'Ribose',
          MonomerNaturalAnalogCode: 'R',
        },
        'R',
      ),
      {
        root: {
          templates: [{ $ref: 'monomerGroupTemplate-A' }],
        },
        'monomerGroupTemplate-A': {
          type: 'monomerGroupTemplate',
          class: KetMonomerClass.RNA,
          templates: [{ $ref: 'monomerTemplate-Ribose___Ribose' }],
          connections: [
            {
              endpoint1: {
                templateId: 'monomerTemplate-Ribose___Ribose',
                attachmentPointId: 'R3',
              },
              endpoint2: {
                templateId: 'monomerTemplate-A___A',
                attachmentPointId: 'R1',
              },
            },
            {
              endpoint1: {
                templateId: 'monomerTemplate-P___P',
                attachmentPointId: 'R1',
              },
              endpoint2: {
                templateId: 'monomerTemplate-Ribose___Ribose',
                attachmentPointId: 'R1',
              },
            },
          ],
        },
      },
    );

    expect(values.presetRequirements).toEqual({
      type: KetMonomerClass.Sugar,
      attachmentPoints: ['R1', 'R3'],
    });
  });

  it.each([
    [KetMonomerClass.Base, 'Base', ['R1']],
    [KetMonomerClass.Sugar, 'Sugar', ['R1', 'R3']],
    [KetMonomerClass.Phosphate, 'Phosphate', ['R2']],
  ] as const)(
    'collects default required attachment points for a %s in an RNA preset without explicit connections',
    (monomerClass, id, attachmentPoints) => {
      const values = getEditAllInstancesInitialValues(
        createMonomer({
          id,
          MonomerClass: monomerClass,
          MonomerCode: id,
          MonomerName: id,
          MonomerNaturalAnalogCode: id,
          Name: id,
        }),
        {
          root: {
            templates: [{ $ref: 'monomerGroupTemplate-A' }],
          },
          'monomerGroupTemplate-A': {
            type: 'monomerGroupTemplate',
            class: KetMonomerClass.RNA,
            templates: [
              { $ref: 'monomerTemplate-Base' },
              { $ref: 'monomerTemplate-Sugar' },
              { $ref: 'monomerTemplate-Phosphate' },
            ],
          },
          'monomerTemplate-Base': {
            class: KetMonomerClass.Base,
          },
          'monomerTemplate-Sugar': {
            class: KetMonomerClass.Sugar,
          },
          'monomerTemplate-Phosphate': {
            class: KetMonomerClass.Phosphate,
          },
        },
      );

      expect(values.presetRequirements).toEqual({
        type: monomerClass,
        attachmentPoints,
      });
    },
  );

  it('does not require sugar attachment points for default preset connections to absent components', () => {
    const values = getEditAllInstancesInitialValues(
      createMonomer({
        id: 'Sugar',
        MonomerClass: KetMonomerClass.Sugar,
        MonomerCode: 'Sugar',
        MonomerName: 'Sugar',
        MonomerNaturalAnalogCode: 'Sugar',
        Name: 'Sugar',
      }),
      {
        root: {
          templates: [{ $ref: 'monomerGroupTemplate-A' }],
        },
        'monomerGroupTemplate-A': {
          type: 'monomerGroupTemplate',
          class: KetMonomerClass.RNA,
          templates: [
            { $ref: 'monomerTemplate-Base' },
            { $ref: 'monomerTemplate-Sugar' },
          ],
        },
        'monomerTemplate-Base': {
          class: KetMonomerClass.Base,
        },
        'monomerTemplate-Sugar': {
          class: KetMonomerClass.Sugar,
        },
      },
    );

    expect(values.presetRequirements).toEqual({
      type: KetMonomerClass.Sugar,
      attachmentPoints: ['R3'],
    });
  });

  it('falls back to Name when MonomerFullName is absent', () => {
    const values = getEditInstanceInitialValues(
      createMonomer(
        {
          MonomerClass: KetMonomerClass.AminoAcid,
          MonomerName: 'C',
          Name: 'Cysteine',
          MonomerNaturalAnalogCode: 'C',
          aliasHELM: 'C',
          aliasBILN: 'C',
        },
        'C',
      ),
    );

    expect(values.name).toBe('Cysteine_Copy');
  });
});

describe('buildAssignedAttachmentPointsMap', () => {
  const mockWizardState = (atoms: number[]): WizardState => ({
    values: {
      type: KetMonomerClass.Base,
      symbol: 'B',
      name: 'Base',
      naturalAnalogue: 'A',
      aliasHELM: '',
      aliasBILN: '',
    },
    errors: {},
    notifications: new Map(),
    structure: { atoms, bonds: [] },
  });

  const assignedAttachmentPoints = new Map<
    AttachmentPointName,
    [number, number]
  >([
    [AttachmentPointName.R1, [1, 10]],
    [AttachmentPointName.R2, [2, 20]],
  ]);

  it('maps all attachment points to the single wizard state for non-RNA presets', () => {
    const monomersToSave = [mockWizardState([1, 2])];
    const map = buildAssignedAttachmentPointsMap(
      monomersToSave,
      assignedAttachmentPoints,
      false,
    );

    expect(map.size).toBe(1);
    expect(map.get(monomersToSave[0])).toEqual(assignedAttachmentPoints);
  });

  it('splits attachment points among components for RNA presets based on structure', () => {
    const sugarState = mockWizardState([1]);
    const baseState = mockWizardState([2]);
    const monomersToSave = [sugarState, baseState];

    const map = buildAssignedAttachmentPointsMap(
      monomersToSave,
      assignedAttachmentPoints,
      true,
    );

    expect(map.size).toBe(2);
    expect(map.get(sugarState)?.size).toBe(1);
    expect(map.get(sugarState)?.get(AttachmentPointName.R1)).toEqual([1, 10]);
    expect(map.get(baseState)?.size).toBe(1);
    expect(map.get(baseState)?.get(AttachmentPointName.R2)).toEqual([2, 20]);
  });
});

describe('getNormalizedLeavingAtomPosition', () => {
  it('normalizes a stretched inter-component bond vector to standard bond length (1)', () => {
    const pos = getNormalizedLeavingAtomPosition(
      new Vec2(10, 0),
      new Vec2(13, 4),
    );

    expect(pos).toBeDefined();
    expect(pos?.x).toBeCloseTo(10.6);
    expect(pos?.y).toBeCloseTo(0.8);
  });

  it('clamps a shorter-than-standard bond vector to neighborAtomPos without overshooting', () => {
    const pos = getNormalizedLeavingAtomPosition(
      new Vec2(2, 2),
      new Vec2(2.5, 2),
    );

    expect(pos).toBeDefined();
    expect(pos?.x).toBeCloseTo(2.5);
    expect(pos?.y).toBeCloseTo(2);
  });

  it('returns undefined when attachment and neighbor atoms coincide', () => {
    expect(
      getNormalizedLeavingAtomPosition(new Vec2(1, 2), new Vec2(1, 2)),
    ).toBeUndefined();
  });

  it('returns undefined when attachmentAtomPos is missing', () => {
    expect(
      getNormalizedLeavingAtomPosition(undefined, new Vec2(5, 6)),
    ).toBeUndefined();
    expect(
      getNormalizedLeavingAtomPosition(new Vec2(1, 2), undefined),
    ).toBeUndefined();
  });
});
