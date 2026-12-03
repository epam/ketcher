import { cloneDeep, isEqual } from 'lodash';
import {
  type AtomLabel,
  type IKetMonomerGroupTemplate,
  type IKetMonomerTemplate,
  type IRnaLabeledPreset,
  type MonomerItemType,
  type RnaPresetCanvasTarget,
  type RnaPresetComponentKey,
  type RnaPresetLibraryUpdate,
  type RnaPresetLibraryUpdateContext,
  type Struct,
  Atom,
  AttachmentPointName,
  BaseMonomer,
  Bond,
  buildRnaPresetConnections,
  getMonomerTemplateReferenceFromMonomerItem,
  hasSameRnaPresetComponent,
  KetMonomerClass,
  KetMonomerGroupTemplateClass,
  KetSerializer,
  KetTemplateType,
  monomerFactory,
  normalizeMonomerAtomsPositions,
  Pool,
  provideEditorInstance,
  setMonomerGroupTemplatePrefix,
  setMonomerTemplatePrefix,
  Vec2,
} from 'ketcher-core';
import {
  Editor,
  type FinishNewMonomersCreationData,
} from '../../../../editor/Editor';
import { isStructureContinuous } from '../../../../editor/utils/structureContinuity';
import type {
  AssignedAttachmentPointsByMonomerType,
  RnaPresetWizardState,
  WizardState,
} from './MonomerCreationWizard.types';
import {
  findBondBetweenRnaPresetComponents,
  getRnaPresetStructureValidationResult,
} from './RnaPresetStructureValidation';
import {
  getLeavingAtomForAttachmentPoint,
  getRequiredAttachmentPointsForPhosphatePosition,
} from './RnaPresetAttachmentPointValidation';
import {
  getCachedRnaPresetSource,
  normalizePresetConnections,
} from './MonomerCreationWizard.library';
import {
  autoAssignPropertiesForHiddenMonomer,
  isValidMonomerName,
} from './MonomerCreationWizardFields.utils';

const roles = ['sugar', 'base', 'phosphate'] as const;
const roleClasses = {
  sugar: KetMonomerClass.Sugar,
  base: KetMonomerClass.Base,
  phosphate: KetMonomerClass.Phosphate,
};

type PreparedComponent = {
  data: FinishNewMonomersCreationData;
  structure: Struct;
  sourceAtomIdMap: ReadonlyMap<number, number>;
};

export type PreparedRnaPresetSave = {
  components: ReadonlyMap<RnaPresetComponentKey, PreparedComponent>;
  /** Connected snapshot; recovered component caps are not canvas atoms. */
  struct: Struct;
  wizardAtomIdMap: ReadonlyMap<number, number>;
  targets: readonly RnaPresetCanvasTarget[];
  updates: readonly RnaPresetLibraryUpdate[];
  source?: {
    ref: string;
    definitions: Readonly<
      Record<string, IKetMonomerTemplate | IKetMonomerGroupTemplate>
    >;
  };
  normalizedSource?: { cachedPreset: IRnaLabeledPreset; id?: string };
};

const createRnaPresetId = (): string => {
  if (crypto.randomUUID) return crypto.randomUUID();

  // HTTP contexts expose getRandomValues but may omit randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
};

const remapPoints = (
  points: ReadonlyMap<AttachmentPointName, readonly [number, number]>,
  atomIds: ReadonlyMap<number, number>,
) => {
  const result = new Map<AttachmentPointName, [number, number]>();
  points.forEach(([attachment, leaving], name) => {
    const attachmentId = atomIds.get(attachment);
    const leavingId = atomIds.get(leaving);
    if (attachmentId === undefined || leavingId === undefined) {
      throw new Error('An RNA preset attachment point is no longer available.');
    }
    result.set(name, [attachmentId, leavingId]);
  });
  return result;
};

const getSourceValues = (item: MonomerItemType): WizardState['values'] => ({
  type: item.props.MonomerClass,
  symbol: item.props.MonomerCode ?? item.label,
  name: item.props.MonomerFullName ?? item.props.Name,
  naturalAnalogue: item.props.MonomerNaturalAnalogCode,
  aliasHELM: item.props.aliasHELM ?? '',
  aliasBILN: item.props.aliasBILN ?? '',
});

const serializeComponent = (
  editor: Editor,
  state: WizardState,
  structure: Struct,
  points: Map<AttachmentPointName, [number, number]>,
  source: MonomerItemType | undefined,
  sourceAtomIdMap: ReadonlyMap<number, number>,
) => {
  const { values } = state;
  const session = editor.monomerCreationState;
  if (!session) {
    throw new Error('The RNA preset wizard is not active.');
  }
  if (!values.type || values.type === 'rnaPreset') {
    throw new Error('The RNA preset contains an invalid component type.');
  }
  if (
    !/^[a-zA-Z0-9-_*]+$/.test(values.symbol) ||
    !isValidMonomerName(values.name, source && getSourceValues(source).name) ||
    Editor.isStructureImpure(structure) ||
    !Editor.isMinimalViableStructure(structure, {
      ...session,
      assignedAttachmentPoints: points,
    }) ||
    !isStructureContinuous(structure)
  ) {
    throw new Error('The RNA preset contains invalid component data.');
  }
  return editor.saveNewMonomer({
    type: values.type,
    symbol: values.symbol,
    name: values.name,
    naturalAnalogue: values.naturalAnalogue,
    modificationTypes: state.modificationTypes,
    aliasHELM: values.aliasHELM,
    aliasBILN: values.aliasBILN,
    hidden: source?.props.hidden ?? true,
    structure,
    attachmentPoints: points,
    source: source
      ? { monomerItem: source, atomIdMap: sourceAtomIdMap }
      : undefined,
  });
};

const makeUpdate = (
  group: IKetMonomerGroupTemplate,
  templates: ReadonlyMap<string, Omit<IKetMonomerTemplate, 'root'>>,
  context: RnaPresetLibraryUpdateContext,
): RnaPresetLibraryUpdate => ({
  data: JSON.stringify({
    root: {
      templates: [
        ...[...templates.keys()].map(($ref) => ({ $ref })),
        { $ref: context.presetRef },
      ],
    },
    ...Object.fromEntries(templates),
    [context.presetRef]: group,
  }),
  presetContext: context,
});

const getPresetProperties = (
  state: RnaPresetWizardState,
  source: NonNullable<Editor['monomerCreationState']>['presetInitialValues'],
) => {
  const properties = {
    idtAliases: cloneDeep(state.preset.properties?.idtAliases),
    aliasAxoLabs: state.preset.properties?.aliasAxoLabs,
  };
  const original = source?.sourcePreset?.properties;
  if (
    (source?.mode === 'all' || source?.mode === 'library') &&
    original &&
    state.preset.name.trim() !== original.name
  ) {
    if (properties.aliasAxoLabs === original?.aliasAxoLabs) {
      properties.aliasAxoLabs = undefined;
    }
    if (properties.idtAliases) {
      const aliases = properties.idtAliases;
      if (isEqual(aliases, original?.idtAliases)) {
        properties.idtAliases = undefined;
      } else if (original?.idtAliases) {
        if (aliases.base === original.idtAliases.base) aliases.base = '';
        (['internal', 'endpoint3', 'endpoint5'] as const).forEach((field) => {
          if (
            aliases.modifications?.[field] ===
            original.idtAliases?.modifications?.[field]
          ) {
            delete aliases.modifications?.[field];
          }
        });
      }
    }
  }
  const { idtAliases, aliasAxoLabs } = properties;
  return { idtAliases, aliasAxoLabs };
};

/** Prepares a loaded preset without changing its wizard, canvas or library. */
export const prepareRnaPresetSave = (
  editor: Editor,
  wizardState: RnaPresetWizardState,
  assignedRolePoints: AssignedAttachmentPointsByMonomerType,
  phosphatePosition: '3' | '5' | undefined,
  connectionLeavingAtoms: ReadonlyMap<string, AtomLabel>,
): PreparedRnaPresetSave => {
  const session = editor.monomerCreationState;
  const request = session?.presetInitialValues;
  const library = provideEditorInstance(
    editor.ketcherId,
  )?.monomersLibraryParsedJson;
  if (!session || !request || !library) {
    throw new Error('The RNA preset wizard is not active.');
  }
  if (
    getRnaPresetStructureValidationResult(editor.struct(), wizardState).issues
      .length > 0 ||
    (wizardState.phosphate.structure?.atoms?.length && !phosphatePosition)
  ) {
    throw new Error('The RNA preset contains an invalid component structure.');
  }
  const wizardAtomIdMap = new Map<number, number>();
  const wizardBondIdMap = new Map<number, number>();
  const struct = editor
    .struct()
    .clone(
      null,
      null,
      true,
      wizardAtomIdMap,
      null,
      null,
      null,
      null,
      null,
      wizardBondIdMap,
    );
  const components = new Map<RnaPresetComponentKey, PreparedComponent>();
  const templates = new Map<string, Omit<IKetMonomerTemplate, 'root'>>();
  const sourceTemplates = new Map<string, IKetMonomerTemplate>();
  const sourceItems: Partial<Record<RnaPresetComponentKey, MonomerItemType>> =
    {};
  const items: Partial<Record<RnaPresetComponentKey, MonomerItemType>> = {};
  const originalSugarConnections = new Set<AttachmentPointName>([
    ...(request.initialValues.base ? [AttachmentPointName.R3] : []),
    ...(request.initialValues.phosphate
      ? [
          request.initialValues.phosphatePosition === 'left'
            ? AttachmentPointName.R1
            : AttachmentPointName.R2,
        ]
      : []),
  ]);

  roles.forEach((role) => {
    const initial = request.initialValues[role];
    if (!initial) return;
    const source = initial.monomerItem;
    const sourceRef = getMonomerTemplateReferenceFromMonomerItem(source);
    const sourceTemplate = library[sourceRef];
    if (
      sourceTemplate?.type !== KetTemplateType.MONOMER_TEMPLATE ||
      !('atoms' in sourceTemplate)
    ) {
      if (request.mode === 'create') return;
      throw new Error(
        'An original RNA preset component is no longer available.',
      );
    }
    const serializer = new KetSerializer();
    const canonicalItem =
      serializer.convertMonomerTemplateToLibraryItem(sourceTemplate);
    if (!hasSameRnaPresetComponent(source, canonicalItem)) {
      if (request.mode === 'create') return;
      throw new Error('An original RNA preset component has changed.');
    }
    sourceTemplates.set(sourceRef, cloneDeep(sourceTemplate));
    sourceItems[role] = source;
  });

  roles.forEach((role) => {
    const state = wizardState[role];
    if (!state.structure?.atoms?.length) return;
    const initial = request.initialValues[role];
    if (state.values.type !== roleClasses[role]) {
      throw new Error('The RNA preset contains an invalid component role.');
    }
    const source = initial?.monomerItem;
    const sourceTemplate =
      source &&
      sourceTemplates.get(getMonomerTemplateReferenceFromMonomerItem(source));
    const serializer = new KetSerializer();
    const atomIds = new Map<number, number>();
    let structure = editor.structSelected(state.structure, atomIds);
    const sourceAtomIds = new Map<number, number>();
    session.rnaComponentSourceAtomIds
      ?.get(role)
      ?.forEach((wizardId, sourceId) => {
        const id = atomIds.get(wizardId);
        if (id !== undefined) sourceAtomIds.set(sourceId, id);
      });
    const assignedPoints = remapPoints(
      assignedRolePoints.get(state) ?? new Map(),
      atomIds,
    );
    const points = new Map(assignedPoints);
    const { attachmentPointsList } =
      BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
        source?.attachmentPoints ?? [],
      );
    const connections =
      role === 'sugar' ? (['base', 'phosphate'] as const) : [role];
    connections.forEach((neighbor) => {
      const other = role === 'sugar' ? neighbor : 'sugar';
      const otherSelection = wizardState[other].structure;
      const releasedSourceConnection =
        role === 'sugar' &&
        Boolean(request.initialValues[neighbor]) &&
        !otherSelection?.atoms?.length;
      if (!otherSelection?.atoms?.length && !releasedSourceConnection) return;
      const bond = otherSelection?.atoms?.length
        ? findBondBetweenRnaPresetComponents(
            editor.struct(),
            state.structure?.atoms ?? [],
            otherSelection.atoms,
          )
        : undefined;
      if (!bond && !releasedSourceConnection) return;
      const leftPhosphate = releasedSourceConnection
        ? request.initialValues.phosphatePosition === 'left'
        : phosphatePosition === '5';
      const requiredAttachmentPoints =
        getRequiredAttachmentPointsForPhosphatePosition(
          leftPhosphate ? '5' : '3',
        );
      const name =
        role === 'base'
          ? AttachmentPointName.R1
          : role === 'sugar' && neighbor === 'base'
            ? AttachmentPointName.R3
            : requiredAttachmentPoints[role];
      if (points.has(name)) {
        if (releasedSourceConnection) return;
        throw new Error(
          'An RNA preset connection attachment point is already assigned.',
        );
      }
      const sourceName =
        neighbor === 'phosphate' && request.initialValues.phosphate
          ? getRequiredAttachmentPointsForPhosphatePosition(
              request.initialValues.phosphatePosition === 'left' ? '5' : '3',
            )[role === 'sugar' ? 'sugar' : 'phosphate']
          : name;
      const sourcePoint =
        source?.attachmentPoints?.[attachmentPointsList.indexOf(sourceName)];
      const sourcePair = initial?.assignedAttachmentPoints.get(sourceName);
      const sourceAttachmentId = sourcePair?.[0] ?? sourcePoint?.attachmentAtom;
      const wizardAttachment = bond
        ? state.structure?.atoms?.includes(bond.begin)
          ? bond.begin
          : bond.end
        : undefined;
      const attachment =
        wizardAttachment === undefined
          ? sourceAttachmentId === undefined
            ? undefined
            : sourceAtomIds.get(sourceAttachmentId)
          : atomIds.get(wizardAttachment);
      const atom =
        attachment === undefined ? undefined : structure.atoms.get(attachment);
      if (attachment === undefined || !atom) {
        if (releasedSourceConnection) return;
        throw new Error(
          'An RNA preset connection atom is no longer available.',
        );
      }
      if (
        releasedSourceConnection &&
        [...assignedPoints.values()].some(
          ([assignedAtom, assignedLeaving]) =>
            assignedAtom === attachment &&
            ![...(initial?.assignedAttachmentPoints ?? [])].some(
              ([originalName, [originalAtom, originalLeaving]]) =>
                !originalSugarConnections.has(originalName) &&
                sourceAtomIds.get(originalAtom) === assignedAtom &&
                sourceAtomIds.get(originalLeaving) === assignedLeaving,
            ),
        )
      ) {
        return;
      }
      const sourceLeaving =
        sourcePair?.[1] ?? sourcePoint?.leavingGroup.atoms[0];
      const sourceLeavingAtoms = sourcePoint?.leavingGroup.atoms.length
        ? sourcePoint.leavingGroup.atoms
        : sourceLeaving === undefined
          ? []
          : [sourceLeaving];
      const override = connectionLeavingAtoms.get(`${role}:${name}`);
      const canRestore =
        source &&
        sourcePoint &&
        sourceLeaving !== undefined &&
        sourceAttachmentId !== undefined &&
        sourceAtomIds.get(sourceAttachmentId) === attachment &&
        sourceLeavingAtoms.every((id) => !sourceAtomIds.has(id)) &&
        (!override ||
          source.struct.atoms.get(sourceLeaving)?.label === override);
      if (canRestore && source && sourcePoint && sourceLeaving !== undefined) {
        const sourceAttachment = source.struct.atoms.get(
          sourceAttachmentId ?? sourcePoint.attachmentAtom,
        );
        if (!sourceAttachment)
          throw new Error('An original RNA preset attachment atom is missing.');
        const shift = atom.pp.sub(sourceAttachment.pp);
        sourceLeavingAtoms.forEach((id) => {
          const original = source.struct.atoms.get(id);
          if (!original)
            throw new Error('An original RNA preset leaving group is missing.');
          const copy = original.clone();
          copy.pp = copy.pp.add(shift);
          if (copy.label !== 'R#') copy.rglabel = null;
          sourceAtomIds.set(id, structure.atoms.add(copy));
        });
        source.struct.bonds.forEach((sourceBond) => {
          if (
            (sourceLeavingAtoms.includes(sourceBond.begin) ||
              sourceLeavingAtoms.includes(sourceBond.end)) &&
            sourceAtomIds.has(sourceBond.begin) &&
            sourceAtomIds.has(sourceBond.end)
          )
            structure.bonds.add(sourceBond.clone(sourceAtomIds));
        });
        const leaving = sourceAtomIds.get(sourceLeaving);
        if (leaving === undefined)
          throw new Error('Unable to restore an RNA preset leaving group.');
        points.set(name, [attachment, leaving]);
      } else {
        const otherAtom =
          bond &&
          editor
            .struct()
            .atoms.get(wizardAttachment === bond.begin ? bond.end : bond.begin);
        const originalAttachment =
          sourceAttachmentId === undefined
            ? undefined
            : source?.struct.atoms.get(sourceAttachmentId);
        const originalLeaving =
          sourceLeaving === undefined
            ? undefined
            : source?.struct.atoms.get(sourceLeaving);
        const direction =
          otherAtom && wizardAttachment !== undefined
            ? otherAtom.pp.sub(
                editor.struct().atoms.get(wizardAttachment)?.pp ?? atom.pp,
              )
            : originalAttachment && originalLeaving
              ? originalLeaving.pp.sub(originalAttachment.pp)
              : new Vec2(1, 0);
        const leaving = structure.atoms.add(
          new Atom({
            label:
              override ??
              getLeavingAtomForAttachmentPoint(roleClasses[role], name),
            pp: atom.pp.add(direction),
          }),
        );
        structure.bonds.add(
          new Bond({ begin: attachment, end: leaving, type: 1 }),
        );
        points.set(name, [attachment, leaving]);
      }
    });

    // Source order makes recovered groups comparable despite wizard renumbering.
    const orderedAtoms = [...(source?.struct.atoms.keys() ?? [])]
      .flatMap((id) => (sourceAtomIds.has(id) ? [sourceAtomIds.get(id)] : []))
      .filter((id): id is number => id !== undefined);
    const orderedBonds = [...(source?.struct.bonds.values() ?? [])].flatMap(
      (bond) => {
        const begin = sourceAtomIds.get(bond.begin);
        const end = sourceAtomIds.get(bond.end);
        const match = [...structure.bonds].find(
          ([, current]) => current.begin === begin && current.end === end,
        );
        return match ? [match[0]] : [];
      },
    );
    structure.atoms = new Pool(
      [...new Set([...orderedAtoms, ...structure.atoms.keys()])].map((id) => {
        const atom = structure.atoms.get(id);
        if (!atom) throw new Error('An RNA preset atom is missing.');
        return [id, atom];
      }),
    );
    structure.bonds = new Pool(
      [...new Set([...orderedBonds, ...structure.bonds.keys()])].map((id) => {
        const bond = structure.bonds.get(id);
        if (!bond) throw new Error('An RNA preset bond is missing.');
        return [id, bond];
      }),
    );
    const serializedIds = new Map<number, number>();
    structure = structure.clone(null, null, true, serializedIds);
    const serializedSourceIds = new Map(
      [...sourceAtomIds].map(([sourceId, id]) => {
        const serializedId = serializedIds.get(id);
        if (serializedId === undefined)
          throw new Error('An RNA preset source atom is missing.');
        return [sourceId, serializedId];
      }),
    );
    let values = state.values;
    const clearedSourceSymbol =
      source && !values.symbol.trim() && getSourceValues(source).symbol.trim();
    if (!source || clearedSourceSymbol) {
      const defaults = autoAssignPropertiesForHiddenMonomer(
        values,
        wizardState.preset.name.trim(),
      );
      values = source ? { ...values, symbol: defaults.symbol } : defaults;
    }
    const result = serializeComponent(
      editor,
      { ...state, values },
      structure,
      remapPoints(points, serializedIds),
      source,
      serializedSourceIds,
    );
    let unchanged = false;
    if (source && initial) {
      const baselineIds = new Map<number, number>();
      const baseline = source.struct.clone(null, null, true, baselineIds);
      const original = serializeComponent(
        editor,
        {
          ...state,
          values: getSourceValues(source),
          modificationTypes: [...(source.props.modificationTypes ?? [])],
        },
        baseline,
        remapPoints(initial.assignedAttachmentPoints, baselineIds),
        source,
        baselineIds,
      );
      unchanged =
        sourceTemplate !== undefined &&
        hasSameRnaPresetComponent(
          original.monomer.monomerItem,
          result.monomer.monomerItem,
        ) &&
        isEqual(original.monomerTemplate.atoms, result.monomerTemplate.atoms) &&
        isEqual(
          normalizeMonomerAtomsPositions(sourceTemplate.atoms).map(
            ({ location }) => location,
          ),
          result.monomerTemplate.atoms.map(({ location }) => location),
        );
    }
    const template =
      unchanged && sourceTemplate
        ? cloneDeep(sourceTemplate)
        : {
            ...result.monomerTemplate,
            id: createRnaPresetId(),
          };
    const ref = setMonomerTemplatePrefix(template.id);
    template.root = {
      ...result.monomerTemplate.root,
      templates: [{ $ref: ref }],
    };
    const { root: _root, ...definition } = template;
    const item = serializer.convertMonomerTemplateToLibraryItem(template);
    const [Monomer] = monomerFactory(item);
    const data: FinishNewMonomersCreationData = {
      monomer: new Monomer(item, result.monomer.position),
      monomerTemplate: template,
      monomerRef: ref,
      monomerStructureInWizard: {
        atoms: state.structure.atoms
          .map((id) => wizardAtomIdMap.get(id))
          .filter((id): id is number => id !== undefined),
        bonds: (state.structure.bonds ?? [])
          .map((id) => wizardBondIdMap.get(id))
          .filter((id): id is number => id !== undefined),
      },
      atomIdMap: new Map(
        [...atomIds].flatMap(([wizardId, id]) => {
          const snapshotId = wizardAtomIdMap.get(wizardId);
          const serializedId = serializedIds.get(id);
          return snapshotId === undefined || serializedId === undefined
            ? []
            : [[snapshotId, serializedId]];
        }),
      ),
    };
    templates.set(
      ref,
      unchanged && sourceTemplate ? cloneDeep(sourceTemplate) : definition,
    );
    items[role] = item;
    components.set(role, {
      data,
      structure,
      sourceAtomIdMap: serializedSourceIds,
    });
  });
  // Keep a new preset version distinct when every retained component is reused.
  const sugar = components.get('sugar');
  if (
    request.mode !== 'create' &&
    sugar &&
    roles.every((role) => {
      const item = items[role];
      const source = sourceItems[role];
      return (
        !item ||
        (source !== undefined &&
          getMonomerTemplateReferenceFromMonomerItem(item) ===
            getMonomerTemplateReferenceFromMonomerItem(source))
      );
    })
  ) {
    const previousRef = sugar.data.monomerRef;
    const { monomerTemplate } = sugar.data;
    monomerTemplate.id = createRnaPresetId();
    const ref = setMonomerTemplatePrefix(monomerTemplate.id);
    monomerTemplate.root = {
      ...monomerTemplate.root,
      templates: [{ $ref: ref }],
    };
    sugar.data.monomerRef = ref;
    const item = sugar.data.monomer.monomerItem;
    item.props = { ...item.props, id: monomerTemplate.id };
    items.sugar = item;
    const { root: _root, ...definition } = monomerTemplate;
    const entries = [...templates];
    templates.clear();
    entries.forEach(([key, value]) => {
      templates.set(
        key === previousRef ? ref : key,
        key === previousRef ? definition : value,
      );
    });
  }
  const id = createRnaPresetId();
  const presetRef = setMonomerGroupTemplatePrefix(id);
  const group: IKetMonomerGroupTemplate = {
    type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
    class: KetMonomerGroupTemplateClass.RNA,
    id,
    name: wizardState.preset.name.trim(),
    ...getPresetProperties(wizardState, request),
    templates: [...templates.keys()].map(($ref) => ({ $ref })),
    connections: buildRnaPresetConnections(
      items,
      phosphatePosition === '5' ? 'left' : 'right',
    ),
  };
  const sourceRef =
    request.sourcePreset &&
    setMonomerGroupTemplatePrefix(request.sourcePreset.id);
  let context: RnaPresetLibraryUpdateContext =
    request.mode === 'create'
      ? { mode: 'create', presetRef }
      : {
          mode: request.mode,
          presetRef,
          sourcePresetRef: setMonomerGroupTemplatePrefix(
            request.sourcePreset.id,
          ),
        };
  const prepared: PreparedRnaPresetSave = {
    components,
    struct,
    wizardAtomIdMap,
    targets: cloneDeep(request.targets),
    updates: [],
  };
  if (request.mode !== 'create' && sourceRef) {
    const existing = library[sourceRef];
    const sourceGroup: IKetMonomerGroupTemplate = {
      type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
      class: KetMonomerGroupTemplateClass.RNA,
      id: request.sourcePreset.id,
      name: request.sourcePreset.properties.name,
      idtAliases: cloneDeep(request.sourcePreset.properties.idtAliases),
      aliasAxoLabs: request.sourcePreset.properties.aliasAxoLabs,
      templates: [...sourceTemplates.keys()].map(($ref) => ({ $ref })),
      connections: buildRnaPresetConnections(
        sourceItems,
        request.initialValues.phosphatePosition,
      ),
    };
    if (existing) {
      if (
        existing.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE ||
        existing.name !== sourceGroup.name ||
        !isEqual(existing.idtAliases, sourceGroup.idtAliases) ||
        existing.aliasAxoLabs !== sourceGroup.aliasAxoLabs ||
        !isEqual(
          new Set(existing.templates.map(({ $ref }) => $ref)),
          new Set(sourceTemplates.keys()),
        ) ||
        !isEqual(
          normalizePresetConnections(
            existing.connections ?? buildRnaPresetConnections(sourceItems),
          ),
          normalizePresetConnections(sourceGroup.connections ?? []),
        )
      ) {
        throw new Error('The original RNA preset has changed.');
      }
      const sourcePreset = cloneDeep(existing);
      prepared.source = {
        ref: sourceRef,
        definitions: {
          ...Object.fromEntries(sourceTemplates),
          [sourceRef]: sourcePreset,
        },
      };
      context = {
        mode: request.mode,
        presetRef,
        sourcePresetRef: sourceRef,
        sourcePreset,
      };
    } else {
      const cachedPreset = getCachedRnaPresetSource(request, sourceGroup);
      prepared.source = {
        ref: sourceRef,
        definitions: Object.fromEntries(sourceTemplates),
      };
      prepared.normalizedSource = { cachedPreset };
      let sourceId = request.sourcePreset.id;
      if (
        (request.mode === 'all' || request.mode === 'library') &&
        group.name === sourceGroup.name &&
        !cachedPreset.id
      ) {
        sourceId = createRnaPresetId();
        prepared.normalizedSource.id = sourceId;
      }
      context = {
        mode: request.mode,
        presetRef,
        sourcePresetRef: setMonomerGroupTemplatePrefix(sourceId),
        sourcePreset: { ...sourceGroup, id: sourceId },
      };
    }
  }
  return { ...prepared, updates: [makeUpdate(group, templates, context)] };
};
