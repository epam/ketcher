import { cloneDeep, omit } from 'lodash';
import {
  AttachmentPointName,
  CoreEditor,
  CUSTOM_PRESETS,
  EditorType,
  KetConnectionType,
  KetMonomerClass,
  KetMonomerGroupTemplateClass,
  KetSerializer,
  KetTemplateType,
  MacromoleculesConverter,
  PolymerBond,
  RNABase,
  Struct,
  Sugar,
  Vec2,
  findExactRnaPreset,
  provideEditorInstance,
  type IKetMacromoleculesContent,
  type IRnaPreset,
  type RnaPresetComponentInitialValues,
  type RnaPresetCreationWizardRequest,
} from 'ketcher-core';
import Editor from '../../../../editor/Editor';
import {
  getInitialRnaPresetWizardState,
  prepareRnaPresetWizard,
} from './MonomerCreationWizard.preset';
import { prepareRnaPresetSave } from './MonomerCreationWizard.presetSave';
import { prepareRnaPresetCanvas } from './MonomerCreationWizard.presetCanvas';
import type { WizardState } from './MonomerCreationWizard.types';

vi.mock('ketcher-core', async () => ({
  ...(await vi.importActual<typeof import('ketcher-core')>('ketcher-core')),
  provideEditorInstance: vi.fn(),
}));

const sourceId = '00000000-0000-0000-0000-000000000000';

const createFixture = (
  mode: 'instance' | 'all' | 'library' | 'duplicate',
  terminalRGroups = false,
) => {
  const definitions = [
    {
      type: KetTemplateType.MONOMER_TEMPLATE,
      id: 'sugar',
      class: KetMonomerClass.Sugar,
      classHELM: 'RNA',
      alias: 'R',
      fullName: 'Custom sugar',
      naturalAnalogShort: 'R',
      aliasHELM: 'R',
      aliasBILN: 'R',
      aliasAxoLabs: 'sR',
      idtAliases: { base: 'rR' },
      modificationTypes: [],
      atoms: [
        { label: 'C', location: [-0.5, 0, 0] },
        { label: 'O', location: [0.5, 0, 0] },
        { label: 'H', location: [-1, -1, 0] },
        { label: 'H', location: [-1, 1, 0] },
        { label: 'H', location: [1, 0, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1] },
        { type: 1, atoms: [0, 2] },
        { type: 1, atoms: [0, 3] },
        { type: 1, atoms: [1, 4] },
      ],
      attachmentPoints: [
        {
          label: 'R1',
          type: 'left',
          attachmentAtom: 0,
          leavingGroup: { atoms: [2] },
        },
        {
          label: 'R2',
          type: 'right',
          attachmentAtom: 0,
          leavingGroup: { atoms: [3] },
        },
        {
          label: 'R3',
          type: 'side',
          attachmentAtom: 1,
          leavingGroup: { atoms: [4] },
        },
      ],
      root: { nodes: [], templates: [{ $ref: 'monomerTemplate-sugar' }] },
    },
    {
      type: KetTemplateType.MONOMER_TEMPLATE,
      id: 'base',
      class: KetMonomerClass.Base,
      classHELM: 'RNA',
      alias: 'A',
      fullName: 'Custom base',
      naturalAnalogShort: 'A',
      aliasHELM: 'A',
      aliasBILN: 'A',
      aliasAxoLabs: 'bA',
      idtAliases: { base: 'bA' },
      modificationTypes: [],
      atoms: [
        { label: 'C', location: [-1, -1, 0] },
        { label: 'N', location: [1, -1, 0] },
        { label: 'H', location: [0, 1, 0] },
      ],
      bonds: [
        { type: 1, atoms: [0, 1] },
        { type: 1, atoms: [1, 2] },
      ],
      attachmentPoints: [
        {
          label: 'R1',
          type: 'left',
          attachmentAtom: 1,
          leavingGroup: { atoms: [2] },
        },
      ],
      root: { nodes: [], templates: [{ $ref: 'monomerTemplate-base' }] },
    },
  ];
  if (terminalRGroups) {
    definitions.forEach((definition) => {
      definition.attachmentPoints.forEach((point) => {
        const leaving = point.leavingGroup.atoms[0];
        definition.atoms[leaving].label = 'R#';
        point.attachmentAtom = leaving;
        point.leavingGroup.atoms = [];
      });
    });
    definitions[0].atoms = definitions[0].atoms.map((atom, id) =>
      id === 2 ? { ...atom, charge: 1, isotope: 2, alias: 'cap' } : atom,
    );
  }
  const group = {
    type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
    class: KetMonomerGroupTemplateClass.RNA,
    id: sourceId,
    name: 'Original',
    idtAliases: { base: 'OriginalIDT' },
    aliasAxoLabs: 'OriginalAxo',
    templates: [
      { $ref: 'monomerTemplate-sugar' },
      { $ref: 'monomerTemplate-base' },
    ],
    connections: [
      {
        connectionType: KetConnectionType.SINGLE,
        endpoint1: {
          templateId: 'monomerTemplate-sugar',
          attachmentPointId: AttachmentPointName.R3,
        },
        endpoint2: {
          templateId: 'monomerTemplate-base',
          attachmentPointId: AttachmentPointName.R1,
        },
      },
    ],
  };
  const library: IKetMacromoleculesContent = JSON.parse(
    JSON.stringify({
      root: {
        nodes: [],
        connections: [],
        templates: [...definitions, group].map(({ type, id }) => ({
          $ref: `${type}-${id}`,
        })),
      },
      ...Object.fromEntries(
        [...definitions, group].map((definition) => [
          `${definition.type}-${definition.id}`,
          definition,
        ]),
      ),
    }),
  );
  const serializer = new KetSerializer();
  const component = (ref: string): RnaPresetComponentInitialValues => {
    const template = library[ref];
    if (
      template.type !== KetTemplateType.MONOMER_TEMPLATE ||
      !('atoms' in template)
    )
      throw new Error('Missing test component');
    const monomerItem =
      serializer.convertMonomerTemplateToLibraryItem(template);
    return {
      monomerItem,
      assignedAttachmentPoints: terminalRGroups
        ? new Map<AttachmentPointName, readonly [number, number]>(
            ref === 'monomerTemplate-sugar'
              ? [
                  [AttachmentPointName.R1, [0, 2]],
                  [AttachmentPointName.R2, [0, 3]],
                  [AttachmentPointName.R3, [1, 4]],
                ]
              : [[AttachmentPointName.R1, [1, 2]]],
          )
        : new Map(
            monomerItem.attachmentPoints?.map((point, index) => [
              [
                AttachmentPointName.R1,
                AttachmentPointName.R2,
                AttachmentPointName.R3,
              ][index],
              [point.attachmentAtom, point.leavingGroup.atoms[0]] as const,
            ]),
          ),
    };
  };
  const initialValues = {
    sugar: component('monomerTemplate-sugar'),
    base: component('monomerTemplate-base'),
  };
  const sourcePreset = {
    id: sourceId,
    properties: {
      name: group.name,
      idtAliases: group.idtAliases,
      aliasAxoLabs: group.aliasAxoLabs,
    },
  };
  const target = {
    editorType: EditorType.Micromolecules,
    sgroupIds: { sugar: 0, base: 1 },
  } as const;
  const request: RnaPresetCreationWizardRequest =
    mode === 'library' || mode === 'duplicate'
      ? {
          kind: 'preset',
          origin: 'library',
          mode,
          initialValues,
          sourcePreset,
          targets: [],
        }
      : {
          kind: 'preset',
          origin: 'canvas',
          mode,
          initialValues,
          sourcePreset,
          targets: [target],
        };
  const prepared = prepareRnaPresetWizard(request);
  const session = {
    ...prepared,
    presetInitialValues: request,
    assignedAttachmentPoints: new Map<AttachmentPointName, [number, number]>(),
    potentialAttachmentPoints: new Map<number, Set<number>>(),
    problematicAttachmentPoints: new Set<AttachmentPointName>(),
  };
  const editor = Object.create(Editor.prototype) as Editor;
  Object.assign(editor, {
    render: {
      ctab: { molecule: prepared.struct },
      monomerCreationState: session,
    },
  });
  vi.mocked(provideEditorInstance).mockReturnValue({
    monomersLibraryParsedJson: library,
  } as ReturnType<typeof provideEditorInstance>);
  const empty: WizardState = {
    values: {
      type: undefined,
      symbol: '',
      name: '',
      naturalAnalogue: '',
      aliasHELM: '',
      aliasBILN: '',
    },
    errors: {},
    notifications: new Map(),
  };
  const state = getInitialRnaPresetWizardState(session, {
    sugar: empty,
    base: empty,
    phosphate: empty,
    preset: {
      name: '',
      errors: {},
      notifications: new Map(),
      manuallyModifiedSymbols: { sugar: false, base: false, phosphate: false },
    },
  });
  const source: IRnaPreset = {
    ...sourcePreset.properties,
    id: sourceId,
    sugar: initialValues.sugar.monomerItem,
    base: initialValues.base.monomerItem,
    connections: group.connections,
  };
  return { editor, state, session, source, library, serializer, request };
};

const prepareSave = (fixture: ReturnType<typeof createFixture>) =>
  prepareRnaPresetSave(
    fixture.editor,
    fixture.state,
    new Map(
      (['sugar', 'base'] as const).map((role) => [
        fixture.state[role],
        fixture.session.rnaComponentAttachmentPoints.get(role) ?? new Map(),
      ]),
    ),
    undefined,
    fixture.session.connectionLeavingAtoms,
  );

describe('Code-only RNA preset save identity', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['instance', 'all', 'library', 'duplicate'] as const)(
    'reopens the changed %s version with its new Code and leaves the original recognizable',
    (mode) => {
      const fixture = createFixture(mode);
      const originalLibrary = JSON.stringify(fixture.library);
      const originalSession = cloneDeep(fixture.session);
      fixture.state.preset.name = 'Changed';
      const prepared = prepareSave(fixture);
      const update = prepared.updates[prepared.updates.length - 1];
      const payload: IKetMacromoleculesContent = JSON.parse(
        typeof update.data === 'string'
          ? update.data
          : JSON.stringify(update.data),
      );
      const group = payload[update.presetContext.presetRef];
      if (group.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE)
        throw new Error('Missing saved preset');
      const savedSugar =
        prepared.components.get('sugar')?.data.monomer.monomerItem;
      const savedBase =
        prepared.components.get('base')?.data.monomer.monomerItem;
      if (
        !savedSugar ||
        !savedBase ||
        !fixture.source.sugar ||
        !fixture.source.base
      )
        throw new Error('Missing saved component');
      const changed: IRnaPreset = {
        ...group,
        sugar: savedSugar,
        base: savedBase,
      };
      const presets = [fixture.source, changed];
      expect(
        findExactRnaPreset({ sugar: savedSugar, base: savedBase }, presets)
          ?.properties.name,
      ).toBe('Changed');
      expect(
        findExactRnaPreset(
          { sugar: fixture.source.sugar, base: fixture.source.base },
          presets,
        )?.properties.name,
      ).toBe('Original');
      expect(group.id).not.toBe(sourceId);
      expect(group.templates).not.toEqual([
        { $ref: 'monomerTemplate-sugar' },
        { $ref: 'monomerTemplate-base' },
      ]);
      expect(new Set(group.templates.map(({ $ref }) => $ref)).size).toBe(2);
      expect(group).not.toHaveProperty('idtAliases');
      expect(group).not.toHaveProperty('aliasAxoLabs');
      for (const [saved, original] of [
        [savedSugar, fixture.source.sugar],
        [savedBase, fixture.source.base],
      ] as const) {
        expect(omit(saved.props, ['id'])).toEqual(omit(original.props, ['id']));
        expect(saved.attachmentPoints).toEqual(original.attachmentPoints);
        expect(fixture.serializer.serialize(saved.struct)).toBe(
          fixture.serializer.serialize(original.struct),
        );
      }
      expect(JSON.stringify(fixture.library)).toBe(originalLibrary);
      expect(fixture.session).toEqual(originalSession);
    },
  );

  it.each(['all', 'library'] as const)(
    'recognizes the new version and retains inherited aliases for unchanged-Code %s edits',
    (mode) => {
      const fixture = createFixture(mode);
      const prepared = prepareSave(fixture);
      const update = prepared.updates[prepared.updates.length - 1];
      const payload: IKetMacromoleculesContent = JSON.parse(
        typeof update.data === 'string'
          ? update.data
          : JSON.stringify(update.data),
      );
      const group = payload[update.presetContext.presetRef];
      if (group.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE)
        throw new Error('Missing saved preset');
      const savedSugar =
        prepared.components.get('sugar')?.data.monomer.monomerItem;
      const savedBase =
        prepared.components.get('base')?.data.monomer.monomerItem;
      if (!savedSugar || !savedBase) throw new Error('Missing saved component');
      const saved: IRnaPreset = {
        ...group,
        sugar: savedSugar,
        base: savedBase,
      };
      const recognized = findExactRnaPreset(
        { sugar: savedSugar, base: savedBase },
        [fixture.source, saved],
      );
      expect(group.id).not.toBe(sourceId);
      expect(recognized?.id).toBe(group.id);
      expect(`monomerGroupTemplate-${recognized?.id}`).toBe(
        update.presetContext.presetRef,
      );
      expect(group).toMatchObject({
        name: 'Original',
        idtAliases: { base: 'OriginalIDT' },
        aliasAxoLabs: 'OriginalAxo',
      });
    },
  );
});

describe('terminal R-group RNA preset saves', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['unchanged', 'delete', 'swap', 'reuse'] as const)(
    'immediately recognizes the saved Micro version after %s free attachment points',
    (edit) => {
      const fixture = createFixture('all', true);
      const sugar = new Sugar(fixture.request.initialValues.sugar.monomerItem);
      const baseItem = fixture.request.initialValues.base?.monomerItem;
      if (!baseItem) throw new Error('Missing test base');
      const base = new RNABase(baseItem);
      const manager = new KetSerializer().deserializeToDrawingEntities(
        '{"root":{"nodes":[],"connections":[],"templates":[]}}',
      )?.drawingEntitiesManager;
      if (!manager) throw new Error('Unable to create the test canvas');
      manager.monomers.set(sugar.id, sugar);
      manager.monomers.set(base.id, base);
      const bond = new PolymerBond(sugar, base);
      sugar.setBond(AttachmentPointName.R3, bond);
      base.setBond(AttachmentPointName.R1, bond);
      manager.polymerBonds.set(bond.id, bond);
      const original = new Struct();
      const converted = MacromoleculesConverter.convertDrawingEntitiesToStruct(
        manager,
        original,
        undefined,
        true,
      );
      expect(converted.conversionErrorMessage).toBe('');
      if (!fixture.request.sourcePreset) throw new Error('Missing test source');
      const request: RnaPresetCreationWizardRequest = {
        kind: 'preset',
        origin: 'canvas',
        mode: 'all',
        initialValues: fixture.request.initialValues,
        sourcePreset: fixture.request.sourcePreset,
        targets: [
          {
            editorType: EditorType.Macromolecules,
            monomerIds: { sugar: sugar.id, base: base.id },
          },
        ],
      };
      fixture.session.presetInitialValues = request;
      fixture.state.preset.name = 'Changed';
      fixture.state.sugar.values.name = 'Saved sugar';
      const points = fixture.session.rnaComponentAttachmentPoints.get('sugar');
      const first = points?.get(AttachmentPointName.R1);
      const second = points?.get(AttachmentPointName.R2);
      if (!points || !first || !second) throw new Error('Missing free points');
      if (edit === 'delete') points.delete(AttachmentPointName.R1);
      if (edit === 'swap') {
        points.set(AttachmentPointName.R1, second);
        points.set(AttachmentPointName.R2, first);
      }
      if (edit === 'reuse') {
        points.delete(AttachmentPointName.R2);
        points.set(AttachmentPointName.R1, second);
        const cap = fixture.editor.struct().atoms.get(second[1]);
        if (!cap) throw new Error('Missing replacement cap');
        cap.label = 'H';
      }
      const before = cloneDeep(original);
      const sessionBefore = cloneDeep(fixture.session);
      const prepared = prepareSave(fixture);
      const candidate = prepareRnaPresetCanvas(
        original,
        request,
        prepared,
        new Map(
          [...converted.monomerToAtomIdMap].map(([monomer, ids]) => [
            monomer.id,
            ids,
          ]),
        ),
        new Vec2(),
      );
      const savedSugar = prepared.components.get('sugar')?.data;
      const savedBase = prepared.components.get('base')?.data;
      if (!candidate || !savedSugar || !savedBase)
        throw new Error('Missing saved canvas');
      const editor = Object.create(CoreEditor.prototype) as CoreEditor;
      Object.assign(editor, {
        _monomersLibrary: [sugar.monomerItem, base.monomerItem],
        _monomersLibraryParsedJson: cloneDeep(fixture.library),
        events: { updateMonomersLibrary: { dispatch: vi.fn() } },
        micromoleculesEditor: {
          struct: () => candidate,
          explicitSelected: () => ({ sgroups: [...candidate.sgroups.keys()] }),
        },
      });
      editor.updateRnaPresetLibrary(prepared.updates);
      const update = prepared.updates[0];
      const group =
        editor.monomersLibraryParsedJson?.[update.presetContext.presetRef];
      if (group?.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE)
        throw new Error('Missing saved group');
      const recognized = editor.getSelectedRnaPreset(EditorType.Micromolecules);
      if (!recognized) throw new Error('Saved canvas is not recognized');
      expect(
        findExactRnaPreset(recognized.composition, [
          fixture.source,
          {
            ...group,
            sugar: savedSugar.monomer.monomerItem,
            base: savedBase.monomer.monomerItem,
          },
        ])?.id,
      ).toBe(group.id);
      for (const map of recognized.atomIdMaps?.values() ?? []) {
        for (const liveId of map.values())
          expect(candidate.atoms.has(liveId)).toBe(true);
      }
      if (recognized.target.editorType !== EditorType.Micromolecules)
        throw new Error('Expected a Micro target');
      const sugarId = recognized.target.sgroupIds.sugar;
      if (sugarId === undefined) throw new Error('Missing Sugar target');
      expect(recognized.atomIdMaps?.get(sugarId)?.has(4)).toBe(false);
      expect(savedSugar.monomerRef).not.toBe('monomerTemplate-sugar');
      expect(savedSugar.monomerTemplate.fullName).toBe('Saved sugar');
      expect(savedSugar.monomerTemplate.atoms[2]).toMatchObject({
        label: 'R#',
        charge: 1,
        isotope: 2,
        alias: 'cap',
      });
      expect(savedSugar.monomerTemplate.atoms[2]).not.toHaveProperty('type');
      expect(savedSugar.monomerTemplate.atoms[2]).not.toHaveProperty('$refs');
      expect(savedSugar.monomer.monomerItem.struct.atoms.get(2)).toMatchObject({
        label: 'R#',
        charge: 1,
        isotope: 2,
        alias: 'cap',
      });
      expect(
        JSON.parse(
          fixture.serializer.serializeMicromolecules(
            savedSugar.monomer.monomerItem.struct,
            savedSugar.monomer,
          ),
        ).mol0.atoms[2],
      ).toMatchObject({
        label: 'R#',
        charge: 1,
        isotope: 2,
        alias: 'cap',
      });
      expect(savedSugar.monomerTemplate.attachmentPoints).toEqual(
        expect.arrayContaining([
          {
            label: 'R3',
            type: 'side',
            attachmentAtom: 4,
            leavingGroup: { atoms: [] },
          },
        ]),
      );
      expect(
        savedSugar.monomerTemplate.attachmentPoints?.find(
          ({ label }) => label === 'R1',
        ),
      ).toEqual(
        edit === 'delete'
          ? undefined
          : {
              label: 'R1',
              type: 'left',
              attachmentAtom: edit === 'reuse' ? 0 : edit === 'swap' ? 3 : 2,
              leavingGroup: { atoms: edit === 'reuse' ? [3] : [] },
            },
      );
      expect(original).toEqual(before);
      expect(fixture.session).toEqual(sessionBefore);
    },
  );
});

describe('cache-only RNA preset saves', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it.each(['duplicate', 'library'] as const)(
    'prepares only the new %s version and keeps the original in the Builder cache',
    (mode) => {
      const fixture = createFixture(mode);
      const sourceRef = `monomerGroupTemplate-${sourceId}`;
      const group = fixture.library[sourceRef];
      if (group.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE)
        throw new Error('Missing source group');
      const { id: _id, type: _type, class: _class, ...cachedPreset } = group;
      const cached = JSON.stringify([{ ...cachedPreset, favorite: true }]);
      localStorage.setItem(CUSTOM_PRESETS, cached);
      delete fixture.library[sourceRef];
      fixture.library.root.templates = fixture.library.root.templates.filter(
        ({ $ref }) => $ref !== sourceRef,
      );
      if (!fixture.request.sourcePreset) throw new Error('Missing test source');
      fixture.request.sourcePreset.id = 'name:Original';
      const before = cloneDeep(fixture.library);
      const prepared = prepareSave(fixture);
      expect(prepared.updates).toHaveLength(1);
      const update = prepared.updates[0];
      const payload: IKetMacromoleculesContent = JSON.parse(
        typeof update.data === 'string'
          ? update.data
          : JSON.stringify(update.data),
      );
      expect(payload).not.toHaveProperty(sourceRef);
      expect(update.presetContext).toMatchObject({
        mode,
        sourcePreset: { name: 'Original', aliasAxoLabs: 'OriginalAxo' },
      });
      expect(prepared.normalizedSource?.cachedPreset).toMatchObject({
        favorite: true,
      });
      if (mode === 'duplicate') {
        expect(prepared.normalizedSource).not.toHaveProperty('id');
        expect(payload[update.presetContext.presetRef]).not.toHaveProperty(
          'aliasAxoLabs',
        );
      } else {
        expect(prepared.normalizedSource?.id).toBeTruthy();
        expect(update.presetContext.sourcePresetRef).toBe(
          `monomerGroupTemplate-${prepared.normalizedSource?.id}`,
        );
      }
      expect(localStorage.getItem(CUSTOM_PRESETS)).toBe(cached);
      expect(fixture.library).toEqual(before);
    },
  );
});
