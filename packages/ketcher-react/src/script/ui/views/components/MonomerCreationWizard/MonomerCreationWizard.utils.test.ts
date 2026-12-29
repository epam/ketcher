import {
  buildAssignedAttachmentPointsMap,
  getEditAllInstancesInitialValues,
  getEditInstanceInitialValues,
  getLibraryEditInitialValues,
  normalizeLeavingGroupAtomPositions,
} from './MonomerCreationWizard.utils';
import {
  Atom,
  AttachmentPointName,
  type BaseMonomer,
  KetMonomerClass,
  Struct,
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

describe('normalizeLeavingGroupAtomPositions', () => {
  const addAtom = (struct: Struct, x: number, y: number) =>
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, y) }));

  it('clamps a stretched bond to the standard bond length (1) without mutating the original struct', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 10, 0);
    const leavingAtomId = addAtom(struct, 13, 4);
    const unrelatedAtomId = addAtom(struct, 20, 20);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    expect(normalized).not.toBe(struct);
    const leavingAtom = normalized.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(10.6);
    expect(leavingAtom?.pp.y).toBeCloseTo(0.8);

    const unrelatedAtom = normalized.atoms.get(unrelatedAtomId);
    expect(unrelatedAtom?.pp.x).toBeCloseTo(20);
    expect(unrelatedAtom?.pp.y).toBeCloseTo(20);

    const originalLeavingAtom = struct.atoms.get(leavingAtomId);
    expect(originalLeavingAtom?.pp.x).toBeCloseTo(13);
    expect(originalLeavingAtom?.pp.y).toBeCloseTo(4);
  });

  it('leaves a shorter-than-standard bond unchanged', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 2, 2);
    const leavingAtomId = addAtom(struct, 2.5, 2);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = normalized.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(2.5);
    expect(leavingAtom?.pp.y).toBeCloseTo(2);
  });

  it('leaves a standard-length bond unchanged', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 0, 0);
    const leavingAtomId = addAtom(struct, 1, 0);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = normalized.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(1);
    expect(leavingAtom?.pp.y).toBeCloseTo(0);
  });

  it('ignores coinciding attachment and leaving atoms', () => {
    const struct = new Struct();
    const attachmentAtomId = addAtom(struct, 1, 2);
    const leavingAtomId = addAtom(struct, 1, 2);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([[AttachmentPointName.R1, [attachmentAtomId, leavingAtomId]]]),
    );

    const leavingAtom = normalized.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(1);
    expect(leavingAtom?.pp.y).toBeCloseTo(2);
  });

  it('ignores missing atom IDs', () => {
    const struct = new Struct();
    const leavingAtomId = addAtom(struct, 13, 4);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([
        [AttachmentPointName.R1, [999, leavingAtomId]],
        [AttachmentPointName.R2, [leavingAtomId, 999]],
      ]),
    );

    const leavingAtom = normalized.atoms.get(leavingAtomId);
    expect(leavingAtom?.pp.x).toBeCloseTo(13);
    expect(leavingAtom?.pp.y).toBeCloseTo(4);
  });

  it('handles multiple attachment points independently', () => {
    const struct = new Struct();
    const r1AttachmentAtomId = addAtom(struct, 10, 0);
    const r1LeavingAtomId = addAtom(struct, 13, 4);
    const r2AttachmentAtomId = addAtom(struct, 0, 0);
    const r2LeavingAtomId = addAtom(struct, 1, 0);

    const normalized = normalizeLeavingGroupAtomPositions(
      struct,
      new Map([
        [AttachmentPointName.R1, [r1AttachmentAtomId, r1LeavingAtomId]],
        [AttachmentPointName.R2, [r2AttachmentAtomId, r2LeavingAtomId]],
      ]),
    );

    const r1LeavingAtom = normalized.atoms.get(r1LeavingAtomId);
    expect(r1LeavingAtom?.pp.x).toBeCloseTo(10.6);
    expect(r1LeavingAtom?.pp.y).toBeCloseTo(0.8);

    const r2LeavingAtom = normalized.atoms.get(r2LeavingAtomId);
    expect(r2LeavingAtom?.pp.x).toBeCloseTo(1);
    expect(r2LeavingAtom?.pp.y).toBeCloseTo(0);
  });
});
