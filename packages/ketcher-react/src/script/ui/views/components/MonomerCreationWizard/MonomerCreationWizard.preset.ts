import {
  type MonomerCreationState,
  type RnaComponentAtoms,
  type RnaComponentAttachmentPoints,
  type RnaPresetCreationWizardRequest,
  type RnaPresetComponentKey,
  AtomLabel,
  BaseMonomer,
  EditorType,
  AttachmentPointName,
  Bond,
  getRnaPresetCopyCode,
  Struct,
  Vec2,
  assert,
} from 'ketcher-core';
import type {
  RnaPresetWizardState,
  WizardState,
} from './MonomerCreationWizard.types';

const componentKeys = ['sugar', 'base', 'phosphate'] as const;

export const prepareRnaPresetWizard = (
  request: RnaPresetCreationWizardRequest,
) => {
  const struct = new Struct();
  const rnaComponentAtoms: RnaComponentAtoms = new Map();
  const rnaComponentAttachmentPoints: RnaComponentAttachmentPoints = new Map();
  const connectionLeavingAtoms = new Map<string, AtomLabel>();
  const componentAtomIdMaps = new Map<
    RnaPresetComponentKey,
    Map<number, number>
  >();
  const rnaComponentCenters = new Map<RnaPresetComponentKey, Vec2>();
  const isMicroCanvas =
    request.origin === 'canvas' &&
    request.targets[0].editorType === EditorType.Micromolecules;

  componentKeys.forEach((key) => {
    const initial = request.initialValues[key];
    if (!initial) return;
    const atomIdMap = new Map<number, number>();
    const bondIdMap = new Map<number, number>();
    initial.monomerItem.struct.mergeInto(
      struct,
      null,
      null,
      true,
      false,
      atomIdMap,
      null,
      null,
      null,
      null,
      null,
      bondIdMap,
    );
    const { flip, rotate } = initial.monomerItem.transformation ?? {};
    if (isMicroCanvas && (flip || rotate)) {
      const { min, max } = initial.monomerItem.struct.getCoordBoundingBoxObj();
      rnaComponentCenters.set(key, min.add(max).scaled(0.5));
    }
    const points = new Map<AttachmentPointName, [number, number]>();
    initial.assignedAttachmentPoints.forEach(([attachment, leaving], name) => {
      const attachmentId = atomIdMap.get(attachment);
      const leavingId = atomIdMap.get(leaving);
      assert(attachmentId !== undefined && leavingId !== undefined);
      const leavingAtom = struct.atoms.get(leavingId);
      if (leavingAtom && leavingAtom.label !== 'R#') leavingAtom.rglabel = null;
      points.set(name, [attachmentId, leavingId]);
    });
    rnaComponentAttachmentPoints.set(key, points);
    componentAtomIdMaps.set(key, atomIdMap);
    rnaComponentAtoms.set(key, {
      atoms: [...atomIdMap.values()],
      bonds: [...bondIdMap.values()],
    });
  });
  struct.functionalGroups.clear();
  [...struct.sgroups.keys()].forEach((id) => struct.sGroupDelete(id));

  const connect = (
    key: 'base' | 'phosphate',
    sugarPoint: AttachmentPointName,
    componentPoint: AttachmentPointName,
    offset: Vec2,
  ) => {
    const component = request.initialValues[key];
    if (!component) return;
    const sugarPoints = rnaComponentAttachmentPoints.get('sugar');
    const componentPoints = rnaComponentAttachmentPoints.get(key);
    const sugarPair = sugarPoints?.get(sugarPoint);
    const componentPair = componentPoints?.get(componentPoint);
    assert(sugarPair && componentPair);

    const attachmentAtoms = (
      role: RnaPresetComponentKey,
      name: AttachmentPointName,
      pair: [number, number],
    ) => {
      const leavingAtom = struct.atoms.get(pair[1]);
      const label = Object.values(AtomLabel).find(
        (label) => label === leavingAtom?.label,
      );
      if (label) connectionLeavingAtoms.set(`${role}:${name}`, label);
      const attachmentAtom = struct.atoms.get(pair[0]);
      assert(attachmentAtom);
      if (attachmentAtom.label !== 'R#') return pair[0];
      const bond = [...struct.bonds.values()].find(
        (bond) => bond.begin === pair[0] || bond.end === pair[0],
      );
      assert(bond);
      return bond.begin === pair[0] ? bond.end : bond.begin;
    };
    const sugarAttachment = attachmentAtoms('sugar', sugarPoint, sugarPair);
    const componentAttachment = attachmentAtoms(
      key,
      componentPoint,
      componentPair,
    );
    const sugarAtom = struct.atoms.get(sugarAttachment);
    const componentAtom = struct.atoms.get(componentAttachment);
    assert(sugarAtom && componentAtom);
    const shift = sugarAtom.pp.add(offset).sub(componentAtom.pp);
    const center = rnaComponentCenters.get(key);
    if (center) rnaComponentCenters.set(key, center.add(shift));
    rnaComponentAtoms.get(key)?.atoms.forEach((id) => {
      const atom = struct.atoms.get(id);
      if (atom) atom.pp = atom.pp.add(shift);
    });

    const removeLeavingGroup = (
      role: RnaPresetComponentKey,
      name: AttachmentPointName,
      pair: [number, number],
    ) => {
      const source = request.initialValues[role];
      assert(source);
      const sourcePoints = source.monomerItem.attachmentPoints ?? [];
      const { attachmentPointsList } =
        BaseMonomer.getAttachmentPointDictFromMonomerDefinition(sourcePoints);
      const point = sourcePoints[attachmentPointsList.indexOf(name)];
      const atomIds = componentAtomIdMaps.get(role);
      const leavingAtoms = point?.leavingGroup.atoms.map((id) =>
        atomIds?.get(id),
      ) ?? [pair[1]];
      [...leavingAtoms, pair[1]].forEach((id) => {
        if (id !== undefined) struct.atoms.delete(id);
      });
      rnaComponentAttachmentPoints.get(role)?.delete(name);
    };
    removeLeavingGroup('sugar', sugarPoint, sugarPair);
    removeLeavingGroup(key, componentPoint, componentPair);
    [...struct.bonds.entries()].forEach(([id, bond]) => {
      if (!struct.atoms.has(bond.begin) || !struct.atoms.has(bond.end)) {
        struct.bonds.delete(id);
      }
    });
    struct.bonds.add(
      new Bond({ begin: sugarAttachment, end: componentAttachment, type: 1 }),
    );
  };

  connect(
    'base',
    AttachmentPointName.R3,
    AttachmentPointName.R1,
    new Vec2(0, -1.5),
  );
  const left = request.initialValues.phosphatePosition === 'left';
  connect(
    'phosphate',
    left ? AttachmentPointName.R1 : AttachmentPointName.R2,
    left ? AttachmentPointName.R2 : AttachmentPointName.R1,
    new Vec2(left ? -1.5 : 1.5, 0),
  );
  rnaComponentAtoms.forEach((selection, key) => {
    rnaComponentAtoms.set(key, {
      atoms: selection.atoms.filter((id) => struct.atoms.has(id)),
      bonds: selection.bonds.filter((id) => struct.bonds.has(id)),
    });
  });
  struct.initHalfBonds();
  struct.initNeighbors();
  return {
    struct,
    rnaComponentAtoms,
    rnaComponentAttachmentPoints,
    rnaComponentSourceAtomIds: componentAtomIdMaps,
    connectionLeavingAtoms,
    ...(rnaComponentCenters.size ? { rnaComponentCenters } : {}),
  };
};

export const getInitialRnaPresetWizardState = (
  state: NonNullable<MonomerCreationState>,
  defaultState: RnaPresetWizardState,
): RnaPresetWizardState => {
  const request = state.presetInitialValues;
  if (!request) return defaultState;
  const componentState = (key: RnaPresetComponentKey): WizardState => {
    const component = request.initialValues[key];
    if (!component) return defaultState[key];
    const { props, label } = component.monomerItem;
    return {
      values: {
        type: props.MonomerClass ?? defaultState[key].values.type,
        symbol: props.MonomerCode ?? label,
        name: props.MonomerFullName ?? props.Name,
        naturalAnalogue: props.MonomerNaturalAnalogCode,
        aliasHELM: props.aliasHELM ?? '',
        aliasBILN: props.aliasBILN ?? '',
      },
      modificationTypes: [...(props.modificationTypes ?? [])],
      structure: state.rnaComponentAtoms?.get(key),
      errors: {},
      notifications: new Map(),
    };
  };
  const source = request.sourcePreset?.properties;
  const copyCode = getRnaPresetCopyCode(request.mode, source?.name);
  const { name: _name, ...properties } = source ?? { name: '' };
  const {
    idtAliases: _idtAliases,
    aliasAxoLabs: _aliasAxoLabs,
    ...copyProperties
  } = properties;
  return {
    sugar: componentState('sugar'),
    base: componentState('base'),
    phosphate: componentState('phosphate'),
    preset: {
      ...defaultState.preset,
      name: copyCode ?? source?.name ?? '',
      properties: copyCode ? copyProperties : properties,
      manuallyModifiedSymbols: {
        sugar: true,
        base: Boolean(request.initialValues.base),
        phosphate: Boolean(request.initialValues.phosphate),
      },
    },
  };
};
