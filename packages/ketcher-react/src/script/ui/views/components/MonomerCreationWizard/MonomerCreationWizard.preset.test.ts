import { cloneDeep } from 'lodash';
import {
  Atom,
  AttachmentPointName,
  Bond,
  EditorType,
  KetMonomerClass,
  Struct,
  Vec2,
  type RnaPresetComponentInitialValues,
  type RnaPresetCreationWizardRequest,
} from 'ketcher-core';
import {
  getInitialRnaPresetWizardState,
  prepareRnaPresetWizard,
} from './MonomerCreationWizard.preset';
import type {
  RnaPresetWizardState,
  WizardState,
} from './MonomerCreationWizard.types';

const createComponent = (
  type: KetMonomerClass,
  symbol: string,
  attachmentAtoms: number[],
): RnaPresetComponentInitialValues => {
  const struct = new Struct();
  const names = [
    AttachmentPointName.R1,
    AttachmentPointName.R2,
    AttachmentPointName.R3,
  ];
  attachmentAtoms.forEach((_, index) => {
    struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(index, 0) }));
    if (index > 0)
      struct.bonds.add(new Bond({ begin: index - 1, end: index, type: 1 }));
  });
  const assignedAttachmentPoints = new Map<
    AttachmentPointName,
    [number, number]
  >();
  const attachmentPoints = attachmentAtoms.map((attachmentAtom, index) => {
    const leaving = struct.atoms.add(
      new Atom({ label: 'H', pp: new Vec2(index, 1) }),
    );
    struct.bonds.add(
      new Bond({ begin: attachmentAtom, end: leaving, type: 1 }),
    );
    assignedAttachmentPoints.set(names[index], [attachmentAtom, leaving]);
    return {
      attachmentAtom,
      leavingGroup: { atoms: [leaving] },
      label: names[index],
    };
  });
  struct.initHalfBonds();
  struct.initNeighbors();
  return {
    monomerItem: {
      label: symbol,
      struct,
      attachmentPoints,
      props: {
        MonomerClass: type,
        MonomerName: symbol,
        MonomerCode: symbol,
        Name: `${symbol} name`,
        MonomerFullName: `${symbol} full name`,
        MonomerNaturalAnalogCode: symbol,
        aliasHELM: `${symbol}-helm`,
        aliasBILN: `${symbol}-biln`,
        modificationTypes: [`${symbol} modification`],
      },
    },
    assignedAttachmentPoints,
  };
};

const createDefaultState = (): RnaPresetWizardState => {
  const componentState = (type: KetMonomerClass): WizardState => ({
    values: {
      type,
      symbol: '',
      name: '',
      naturalAnalogue: '',
      aliasHELM: '',
      aliasBILN: '',
    },
    errors: {},
    notifications: new Map(),
  });
  return {
    sugar: componentState(KetMonomerClass.Sugar),
    base: componentState(KetMonomerClass.Base),
    phosphate: componentState(KetMonomerClass.Phosphate),
    preset: {
      name: '',
      errors: {},
      notifications: new Map(),
      manuallyModifiedSymbols: { sugar: false, base: false, phosphate: false },
    },
  };
};

const createRequest = (
  includeBase: boolean,
  phosphatePosition?: 'left' | 'right',
): Extract<RnaPresetCreationWizardRequest, { mode: 'create' }> => {
  const sugar = createComponent(KetMonomerClass.Sugar, 'R', [0, 1, 2]);
  const base = createComponent(KetMonomerClass.Base, 'A', [0]);
  const phosphate = createComponent(KetMonomerClass.Phosphate, 'P', [0, 1]);
  const initialValues = phosphatePosition
    ? {
        sugar,
        ...(includeBase ? { base } : {}),
        phosphate,
        phosphatePosition,
      }
    : { sugar, base };
  return {
    kind: 'preset',
    origin: 'canvas',
    mode: 'create',
    initialValues,
    targets: [
      {
        editorType: EditorType.Micromolecules,
        sgroupIds: phosphatePosition
          ? {
              sugar: 0,
              ...(includeBase ? { base: 1 } : {}),
              phosphate: 2,
              phosphatePosition,
            }
          : { sugar: 0, base: 1 },
      },
    ],
  };
};

const createSession = (request: RnaPresetCreationWizardRequest) => ({
  ...prepareRnaPresetWizard(request),
  presetInitialValues: request,
  assignedAttachmentPoints: new Map<AttachmentPointName, [number, number]>(),
  potentialAttachmentPoints: new Map<number, Set<number>>(),
  problematicAttachmentPoints: new Set<AttachmentPointName>(),
});

describe('loaded RNA preset wizard', () => {
  it.each<{
    name: string;
    includeBase: boolean;
    phosphatePosition?: 'left' | 'right';
    remainingSugarPoints: AttachmentPointName[];
  }>([
    {
      name: 'S-B',
      includeBase: true,
      remainingSugarPoints: [AttachmentPointName.R1, AttachmentPointName.R2],
    },
    {
      name: 'P-S',
      includeBase: false,
      phosphatePosition: 'left',
      remainingSugarPoints: [AttachmentPointName.R2, AttachmentPointName.R3],
    },
    {
      name: 'S-P',
      includeBase: false,
      phosphatePosition: 'right',
      remainingSugarPoints: [AttachmentPointName.R1, AttachmentPointName.R3],
    },
    {
      name: 'P-S-B',
      includeBase: true,
      phosphatePosition: 'left',
      remainingSugarPoints: [AttachmentPointName.R2],
    },
    {
      name: 'S-B-P',
      includeBase: true,
      phosphatePosition: 'right',
      remainingSugarPoints: [AttachmentPointName.R1],
    },
  ])(
    'loads $name with preserved component properties and correctly named connections',
    ({ includeBase, phosphatePosition, remainingSugarPoints }) => {
      const request = createRequest(includeBase, phosphatePosition);
      const source = cloneDeep(request);
      const session = createSession(request);
      const state = getInitialRnaPresetWizardState(
        session,
        createDefaultState(),
      );
      const expectedConnections: (number | undefined)[][] = [];
      const sugarAtoms = session.rnaComponentSourceAtomIds.get('sugar');
      if (includeBase)
        expectedConnections.push([
          sugarAtoms?.get(2),
          session.rnaComponentSourceAtomIds.get('base')?.get(0),
        ]);
      if (phosphatePosition)
        expectedConnections.push([
          sugarAtoms?.get(phosphatePosition === 'left' ? 0 : 1),
          session.rnaComponentSourceAtomIds
            .get('phosphate')
            ?.get(phosphatePosition === 'left' ? 1 : 0),
        ]);
      const ownerByAtom = new Map(
        [...session.rnaComponentAtoms].flatMap(([role, selection]) =>
          selection.atoms.map((id) => [id, role] as const),
        ),
      );
      expect(
        [...session.struct.bonds.values()]
          .filter(
            (bond) => ownerByAtom.get(bond.begin) !== ownerByAtom.get(bond.end),
          )
          .map((bond) => [bond.begin, bond.end]),
      ).toEqual(expectedConnections);
      expect([
        ...(session.rnaComponentAttachmentPoints.get('sugar')?.keys() ?? []),
      ]).toEqual(remainingSugarPoints);
      if (phosphatePosition)
        expect([
          ...(session.rnaComponentAttachmentPoints.get('phosphate')?.keys() ??
            []),
        ]).toEqual([
          phosphatePosition === 'left'
            ? AttachmentPointName.R1
            : AttachmentPointName.R2,
        ]);
      if (includeBase)
        expect(session.rnaComponentAttachmentPoints.get('base')?.size).toBe(0);
      for (const role of ['sugar', 'base', 'phosphate'] as const) {
        const component = request.initialValues[role];
        if (!component) continue;
        const { props } = component.monomerItem;
        const remainingPoints =
          role === 'sugar'
            ? remainingSugarPoints
            : role === 'base'
              ? []
              : [
                  phosphatePosition === 'left'
                    ? AttachmentPointName.R1
                    : AttachmentPointName.R2,
                ];
        const removedAtoms = new Set(
          [...component.assignedAttachmentPoints]
            .filter(([name]) => !remainingPoints.includes(name))
            .map(([, [, leaving]]) => leaving),
        );
        const retainedAtoms = [...component.monomerItem.struct.atoms].filter(
          ([id]) => !removedAtoms.has(id),
        );
        const atomIds = session.rnaComponentSourceAtomIds.get(role);
        expect(state[role].structure?.atoms).toEqual(
          retainedAtoms.map(([id]) => atomIds?.get(id)),
        );
        retainedAtoms.forEach(([id, atom]) => {
          expect(
            session.struct.atoms.get(atomIds?.get(id) ?? -1),
          ).toMatchObject({
            label: atom.label,
            charge: atom.charge,
            isotope: atom.isotope,
          });
        });
        expect(state[role].values).toEqual({
          type: props.MonomerClass,
          symbol: props.MonomerCode,
          name: props.MonomerFullName,
          naturalAnalogue: props.MonomerNaturalAnalogCode,
          aliasHELM: props.aliasHELM,
          aliasBILN: props.aliasBILN,
        });
        expect(state[role].modificationTypes).toEqual(props.modificationTypes);
        expect(state[role].modificationTypes).not.toBe(props.modificationTypes);
      }
      expect(state.preset.name).toBe('');
      expect(request).toEqual(source);
    },
  );

  it.each(['instance', 'duplicate', 'all', 'library'] as const)(
    'applies the %s preset Code and alias policy without changing component fields',
    (mode) => {
      const create = createRequest(true, 'right');
      const sourcePreset = {
        id: 'original-version',
        properties: {
          name: 'Custom',
          idtAliases: { base: 'idt' },
          aliasAxoLabs: 'axo',
        },
      };
      const request: RnaPresetCreationWizardRequest =
        mode === 'library' || mode === 'duplicate'
          ? { ...create, origin: 'library', mode, sourcePreset, targets: [] }
          : { ...create, origin: 'canvas', mode, sourcePreset };
      const state = getInitialRnaPresetWizardState(
        createSession(request),
        createDefaultState(),
      );
      const isCopy = mode === 'instance' || mode === 'duplicate';
      expect(state.preset.name).toBe(isCopy ? 'Custom_Copy' : 'Custom');
      expect(state.preset.properties).toEqual(
        isCopy ? {} : { idtAliases: { base: 'idt' }, aliasAxoLabs: 'axo' },
      );
      expect(state.sugar.values.symbol).toBe('R');
      expect(state.base.values.aliasHELM).toBe('A-helm');
      expect(state.phosphate.values.aliasBILN).toBe('P-biln');
      expect(sourcePreset.properties).toEqual({
        name: 'Custom',
        idtAliases: { base: 'idt' },
        aliasAxoLabs: 'axo',
      });
    },
  );
});
