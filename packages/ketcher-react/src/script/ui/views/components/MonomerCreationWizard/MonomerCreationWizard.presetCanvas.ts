import {
  BaseMonomer,
  type MonomerItemType,
  type RnaPresetComponentKey,
  type RnaPresetCreationWizardRequest,
  Bond,
  AmbiguousMonomer,
  buildRnaPresetConnections,
  createMicroRnaPresetRecognizer,
  EditorType,
  FunctionalGroup,
  getAttachmentPointNumberFromLabel,
  getTerminalRGroupBond,
  hasSameRnaPresetComponent,
  Highlight,
  MacromoleculesConverter,
  MonomerMicromolecule,
  monomerFactory,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'ketcher-core';
import { cloneDeep } from 'lodash';
import type { PreparedRnaPresetSave } from './MonomerCreationWizard.presetSave';
import { prepareRnaPresetWizard } from './MonomerCreationWizard.preset';

const roles = ['sugar', 'base', 'phosphate'] as const;

type OriginalRole = {
  target: number;
  role: RnaPresetComponentKey;
  group: MonomerMicromolecule;
  sourceAtoms: ReadonlyMap<number, number>;
};

const getComponentAttachmentPoints = (
  monomer: BaseMonomer,
  atomIdMap: Map<number, number>,
) =>
  MacromoleculesConverter.convertMonomerAttachmentPointsToSGroupAttachmentPoints(
    monomer,
    atomIdMap,
  ).map((point, index) => {
    const item = monomer.monomerItem;
    const definition = item.attachmentPoints?.[index];
    const bond = definition && getTerminalRGroupBond(item.struct, definition);
    if (point.atomId !== undefined || !definition || !bond) return point;
    const attachment = atomIdMap.get(
      bond.begin === definition.attachmentAtom ? bond.end : bond.begin,
    );
    // Occupied terminal R# caps are absent from the connected canvas.
    return attachment === undefined
      ? point
      : new SGroupAttachmentPoint(
          attachment,
          point.leaveAtomId,
          point.attachmentId,
          point.attachmentPointNumber,
        );
  });

const getAttachmentPointStereo = (
  group: MonomerMicromolecule,
  name: string | undefined,
): number | null => {
  const item = group.monomer.monomerItem;
  const { attachmentPointsList } =
    BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
      item.attachmentPoints ?? [],
    );
  const point =
    item.attachmentPoints?.[
      attachmentPointsList.findIndex((label) => label === name)
    ];
  if (!point) return null;
  const terminalBond = getTerminalRGroupBond(item.struct, point);
  const attachment = terminalBond
    ? terminalBond.begin === point.attachmentAtom
      ? terminalBond.end
      : terminalBond.begin
    : point.attachmentAtom;
  const leavingAtoms = terminalBond
    ? [point.attachmentAtom]
    : point.leavingGroup.atoms;
  for (const id of leavingAtoms) {
    const bondId = item.struct.findBondId(attachment, id);
    const bond = bondId === null ? undefined : item.struct.bonds.get(bondId);
    if (
      bond?.begin === attachment &&
      (bond.stereo === Bond.PATTERN.STEREO.UP ||
        bond.stereo === Bond.PATTERN.STEREO.DOWN)
    ) {
      return bond.stereo;
    }
  }
  return null;
};

const cloneCanvas = (struct: Struct) => {
  const atomIds = new Map<number, number>();
  const bondIds = new Map<number, number>();
  const clone = struct.clone(
    null,
    null,
    false,
    atomIds,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    bondIds,
    true,
  );
  clone.sgroups.forEach((group) => {
    if (!(group instanceof MonomerMicromolecule)) return;
    const source = group.monomer;
    if (source instanceof AmbiguousMonomer) {
      group.monomer = new AmbiguousMonomer(
        source.variantMonomerItem,
        new Vec2(source.position),
      );
    } else {
      const [Monomer] = monomerFactory(source.monomerItem);
      group.monomer = new Monomer(
        { ...source.monomerItem },
        new Vec2(source.position),
      );
    }
    group.pp = group.pp ? new Vec2(group.pp) : null;
  });
  return { struct: clone, atomIds, bondIds };
};

/** Builds the entire target batch without touching either live canvas. */
export const prepareRnaPresetCanvas = (
  original: Struct,
  request: RnaPresetCreationWizardRequest,
  prepared: PreparedRnaPresetSave,
  macroAtomIds: ReadonlyMap<BaseMonomer['id'], ReadonlyMap<number, number>>,
  automaticShift: Vec2,
  phosphatePosition?: '3' | '5',
): Struct | undefined => {
  if (prepared.targets.length === 0) return undefined;
  const originalRoles: OriginalRole[] = [];
  const roleByAtom = new Map<number, OriginalRole>();
  const usedGroups = new Set<number>();
  const recognizeSelection = createMicroRnaPresetRecognizer(original);
  prepared.targets.forEach((target, index) => {
    const currentPreset =
      target.editorType === EditorType.Micromolecules
        ? recognizeSelection({
            sgroups: roles.flatMap((role) =>
              target.sgroupIds[role] === undefined
                ? []
                : [target.sgroupIds[role]],
            ),
          })
        : undefined;
    const currentGroupIds =
      currentPreset?.target.editorType === EditorType.Micromolecules
        ? currentPreset.target.sgroupIds
        : undefined;
    roles.forEach((role) => {
      const id =
        target.editorType === EditorType.Micromolecules
          ? target.sgroupIds[role]
          : target.monomerIds[role];
      if (id === undefined) return;
      const mappedAtoms =
        target.editorType === EditorType.Macromolecules
          ? macroAtomIds.get(id)
          : undefined;
      const group =
        target.editorType === EditorType.Micromolecules
          ? original.sgroups.get(id)
          : [...original.sgroups.values()].find(
              (group) =>
                mappedAtoms &&
                group instanceof MonomerMicromolecule &&
                group.atoms.length === mappedAtoms.size &&
                group.atoms.every((atom) =>
                  [...mappedAtoms.values()].includes(atom),
                ),
            );
      const initial = request.initialValues[role];
      const currentItem =
        target.editorType === EditorType.Micromolecules
          ? currentPreset?.composition[role]
          : group instanceof MonomerMicromolecule
            ? group.monomer.monomerItem
            : undefined;
      if (
        !(group instanceof MonomerMicromolecule) ||
        !initial ||
        !currentItem ||
        (target.editorType === EditorType.Micromolecules &&
          currentGroupIds?.[role] !== id) ||
        usedGroups.has(group.id) ||
        !hasSameRnaPresetComponent(currentItem, initial.monomerItem)
      ) {
        throw new Error('An original RNA preset canvas target has changed.');
      }
      usedGroups.add(group.id);
      const sourceAtoms =
        mappedAtoms ?? currentPreset?.atomIdMaps?.get(group.id);
      if (!sourceAtoms) {
        throw new Error('An original RNA preset atom mapping is missing.');
      }
      const entry = { target: index, role, group, sourceAtoms };
      originalRoles.push(entry);
      group.atoms.forEach((atom) => {
        if (!original.atoms.has(atom) || roleByAtom.has(atom)) {
          throw new Error('An original RNA preset canvas target is invalid.');
        }
        roleByAtom.set(atom, entry);
      });
    });
  });

  const originalInternalBonds = new Map<string, { id: number; bond: Bond }>();
  original.bonds.forEach((bond, id) => {
    const first = roleByAtom.get(bond.begin);
    const second = roleByAtom.get(bond.end);
    if (!first || !second || first === second || first.target !== second.target)
      return;
    const key = `${Math.min(bond.begin, bond.end)}:${Math.max(bond.begin, bond.end)}`;
    if (!originalInternalBonds.has(key))
      originalInternalBonds.set(key, { id, bond });
  });
  const baseline = prepareRnaPresetWizard(request);
  const {
    struct: result,
    atomIds: originalAtomIds,
    bondIds: originalBondIds,
  } = cloneCanvas(original);
  const replacements = new Map<OriginalRole, MonomerMicromolecule>();
  const preservedInternalBonds = new Map<number, Bond>();
  const originalAttachments = new Map<string, number>();
  const componentCanvases: {
    group: MonomerMicromolecule;
    structure: Struct;
    atomIdMap: Map<number, number>;
    shift: Vec2;
    originalRole?: OriginalRole;
    sourceAtomIdMap: ReadonlyMap<number, number>;
  }[] = [];
  const internalPoints = new Set<string>();
  const componentItems: Partial<
    Record<RnaPresetComponentKey, MonomerItemType>
  > = {};
  prepared.components.forEach(({ data }, role) => {
    componentItems[role] = data.monomer.monomerItem;
  });
  const connections = buildRnaPresetConnections(
    componentItems,
    phosphatePosition === '5' ? 'left' : 'right',
  );
  const unchangedComponents = new Set<RnaPresetComponentKey>();
  prepared.components.forEach(({ data, structure, sourceAtomIdMap }, role) => {
    const source = request.initialValues[role]?.monomerItem;
    if (
      !source ||
      !hasSameRnaPresetComponent(source, {
        ...data.monomer.monomerItem,
        label: source.label,
        props: source.props,
      })
    )
      return;
    let translation: Vec2 | undefined;
    const unchanged = [
      ...(baseline.rnaComponentSourceAtomIds.get(role) ?? []),
    ].every(([sourceId, baselineId]) => {
      const before = baseline.struct.atoms.get(baselineId);
      if (!before) return true;
      const id = sourceAtomIdMap.get(sourceId);
      const after = id === undefined ? undefined : structure.atoms.get(id);
      if (!after) return false;
      const difference = after.pp.sub(before.pp);
      translation ??= difference;
      return Vec2.dist(difference, translation) < 1e-6;
    });
    if (unchanged && translation) unchangedComponents.add(role);
  });
  const roleDisplacements = new Map<RnaPresetComponentKey, Vec2>();
  prepared.components.forEach(({ data }, role) => {
    const initial = request.initialValues[role];
    if (!initial) return;
    const normalizedCenter = baseline.rnaComponentCenters?.get(role);
    if (normalizedCenter) {
      roleDisplacements.set(
        role,
        data.monomer.position.sub(normalizedCenter).sub(automaticShift),
      );
      return;
    }
    const sourceAtoms = baseline.rnaComponentSourceAtomIds.get(role);
    for (const [id, atom] of initial.monomerItem.struct.atoms) {
      const baselineId = sourceAtoms?.get(id);
      const baselineAtom =
        baselineId === undefined
          ? undefined
          : baseline.struct.atoms.get(baselineId);
      if (!baselineAtom) continue;
      const bounds = initial.monomerItem.struct.getCoordBoundingBoxObj();
      const initialCenter = bounds.min
        .add(bounds.max)
        .scaled(0.5)
        .add(baselineAtom.pp.sub(atom.pp));
      roleDisplacements.set(
        role,
        data.monomer.position.sub(initialCenter).sub(automaticShift),
      );
      break;
    }
  });

  prepared.targets.forEach((_, target) => {
    const targetRoles = originalRoles.filter(
      (entry) => entry.target === target,
    );
    const shifts = new Map<RnaPresetComponentKey, Vec2>();
    targetRoles.forEach((entry) => {
      const initialAtoms = baseline.rnaComponentSourceAtomIds.get(entry.role);
      let sum = new Vec2(0, 0);
      let count = 0;
      entry.sourceAtoms.forEach((originalId, sourceId) => {
        const baselineId = initialAtoms?.get(sourceId);
        const originalAtom = original.atoms.get(originalId);
        const baselineAtom =
          baselineId === undefined
            ? undefined
            : baseline.struct.atoms.get(baselineId);
        if (originalAtom && baselineAtom) {
          sum = sum.add(originalAtom.pp.sub(baselineAtom.pp));
          count++;
        }
      });
      if (count === 0) {
        throw new Error('An RNA preset position can no longer be restored.');
      }
      shifts.set(entry.role, sum.scaled(1 / count).sub(automaticShift));
    });
    const sugarShift = shifts.get('sugar');
    if (!sugarShift) throw new Error('The original RNA sugar is missing.');
    const atomIds = new Map<number, number>();
    prepared.struct.mergeInto(result, null, null, true, false, atomIds);
    const groupsByRef = new Map<string, MonomerMicromolecule>();
    prepared.components.forEach(
      ({ data, structure, sourceAtomIdMap }, role) => {
        const old = targetRoles.find((entry) => entry.role === role);
        let shift = shifts.get(role) ?? sugarShift;
        const [Monomer] = monomerFactory(data.monomer.monomerItem);
        const monomer = new Monomer(
          {
            ...data.monomer.monomerItem,
            expanded: old?.group.isExpanded() ?? true,
            seqId: old?.group.monomer.monomerItem.seqId,
            transformation: cloneDeep(
              old?.group.monomer.monomerItem.transformation,
            ),
          },
          old?.group.pp
            ? old.group.pp.add(roleDisplacements.get(role) ?? new Vec2(0, 0))
            : data.monomer.position.add(shift),
        );
        if (
          old?.group.pp &&
          (baseline.rnaComponentCenters?.has(role) ||
            monomer.monomerItem.transformation?.rotate ||
            monomer.monomerItem.transformation?.flip)
        ) {
          shift = monomer.position.sub(data.monomer.position);
        }
        const group = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
        group.pp = new Vec2(monomer.position);
        group.data.name = monomer.monomerItem.props.MonomerName;
        group.atoms = (data.monomerStructureInWizard.atoms ?? []).map((id) => {
          const mergedId = atomIds.get(id);
          if (mergedId === undefined)
            throw new Error('An RNA preset atom is missing.');
          const atom = result.atoms.get(mergedId);
          if (!atom) throw new Error('An RNA preset atom is missing.');
          atom.pp = atom.pp.add(shift);
          return mergedId;
        });
        const serializedToMerged = new Map(
          [...data.atomIdMap].flatMap(([snapshotId, serializedId]) => {
            const mergedId = atomIds.get(snapshotId);
            return mergedId === undefined
              ? []
              : [[serializedId, mergedId] as const];
          }),
        );
        serializedToMerged.forEach((mergedId, serializedId) => {
          const atom = result.atoms.get(mergedId);
          const templateAtom =
            monomer.monomerItem.struct.atoms.get(serializedId);
          if (atom?.label === 'R#' && templateAtom?.label === 'R#') {
            // Wizard AP map edits leave the connected atoms' original masks stale.
            atom.rglabel = templateAtom.rglabel;
          }
        });
        group.addAttachmentPoints(
          getComponentAttachmentPoints(monomer, serializedToMerged),
          false,
        );
        group.id = result.sgroups.add(group);
        group.atoms.forEach((id) => result.atoms.get(id)?.sgs.add(group.id));
        result.sGroupForest.insert(group);
        result.functionalGroups.add(new FunctionalGroup(group));
        componentCanvases.push({
          group,
          structure,
          atomIdMap: serializedToMerged,
          shift,
          originalRole: old,
          sourceAtomIdMap,
        });
        groupsByRef.set(data.monomerRef, group);
        if (!old) return;
        replacements.set(old, group);
        if (!unchangedComponents.has(role)) return;
        request.initialValues[role]?.assignedAttachmentPoints.forEach(
          ([sourceId], name) => {
            const number = getAttachmentPointNumberFromLabel(name);
            const point = group
              .getAttachmentPoints()
              .find((point) => point.attachmentPointNumber === number);
            const originalId = old.sourceAtoms.get(sourceId);
            const serializedId = sourceAtomIdMap.get(sourceId);
            const nextId =
              serializedId === undefined
                ? undefined
                : serializedToMerged.get(serializedId);
            if (
              originalId !== undefined &&
              point &&
              nextId === point.atomId &&
              old.group
                .getAttachmentPoints()
                .some(
                  (oldPoint) =>
                    oldPoint.atomId === originalId &&
                    oldPoint.attachmentPointNumber === number,
                )
            ) {
              originalAttachments.set(`${group.id}:${number}`, originalId);
            }
          },
        );
      },
    );
    connections.forEach(({ endpoint1, endpoint2 }) => {
      const first = groupsByRef.get(endpoint1.templateId);
      const second = groupsByRef.get(endpoint2.templateId);
      const firstNumber = getAttachmentPointNumberFromLabel(
        endpoint1.attachmentPointId,
      );
      const secondNumber = getAttachmentPointNumberFromLabel(
        endpoint2.attachmentPointId,
      );
      const firstPoint = first
        ?.getAttachmentPoints()
        .find((point) => point.attachmentPointNumber === firstNumber);
      const secondPoint = second
        ?.getAttachmentPoints()
        .find((point) => point.attachmentPointNumber === secondNumber);
      if (!first || !second || !firstPoint || !secondPoint) {
        throw new Error('An RNA preset internal attachment point is missing.');
      }
      const bondEntry = [...result.bonds].find(
        ([, bond]) =>
          (bond.begin === firstPoint.atomId &&
            bond.end === secondPoint.atomId) ||
          (bond.end === firstPoint.atomId && bond.begin === secondPoint.atomId),
      );
      if (!bondEntry)
        throw new Error('An RNA preset internal connection is missing.');
      const [bondId, bond] = bondEntry;
      const originalFirst = originalAttachments.get(
        `${first.id}:${firstNumber}`,
      );
      const originalSecond = originalAttachments.get(
        `${second.id}:${secondNumber}`,
      );
      const originalBondEntry =
        originalFirst === undefined || originalSecond === undefined
          ? undefined
          : originalInternalBonds.get(
              `${Math.min(originalFirst, originalSecond)}:${Math.max(originalFirst, originalSecond)}`,
            );
      const originalBond = originalBondEntry?.bond;
      const originalFirstNumber =
        originalBond?.begin === originalFirst
          ? originalBond?.beginSuperatomAttachmentPointNumber
          : originalBond?.endSuperatomAttachmentPointNumber;
      const originalSecondNumber =
        originalBond?.end === originalSecond
          ? originalBond?.endSuperatomAttachmentPointNumber
          : originalBond?.beginSuperatomAttachmentPointNumber;
      const canPreserveBond =
        originalBond &&
        (originalFirstNumber === undefined ||
          originalFirstNumber === firstNumber) &&
        (originalSecondNumber === undefined ||
          originalSecondNumber === secondNumber);
      if (!canPreserveBond && (first.isExpanded() || second.isExpanded())) {
        let firstStereo = getAttachmentPointStereo(
          first,
          endpoint1.attachmentPointId,
        );
        let secondStereo = getAttachmentPointStereo(
          second,
          endpoint2.attachmentPointId,
        );
        if (first.isExpanded() !== second.isExpanded()) {
          if (first.isExpanded() && firstStereo !== null) secondStereo = null;
          else if (second.isExpanded() && secondStereo !== null)
            firstStereo = null;
        }
        const stereo =
          firstStereo !== null && secondStereo !== null
            ? Bond.PATTERN.STEREO.NONE
            : (firstStereo ?? secondStereo);
        if (stereo !== null) {
          const attachment =
            firstStereo !== null ? firstPoint.atomId : secondPoint.atomId;
          if (
            stereo !== Bond.PATTERN.STEREO.NONE &&
            bond.begin !== attachment
          ) {
            [bond.begin, bond.end] = [bond.end, bond.begin];
          }
          bond.stereo = stereo;
        }
      }
      bond.beginSuperatomAttachmentPointNumber =
        bond.begin === firstPoint.atomId ? firstNumber : secondNumber;
      bond.endSuperatomAttachmentPointNumber =
        bond.end === secondPoint.atomId ? secondNumber : firstNumber;
      if (
        canPreserveBond &&
        originalBondEntry &&
        originalFirst !== undefined &&
        originalSecond !== undefined
      ) {
        const preserved = originalBond.clone(
          new Map([
            [originalFirst, firstPoint.atomId],
            [originalSecond, secondPoint.atomId],
          ]),
        );
        preserved.beginSuperatomAttachmentPointNumber =
          preserved.begin === firstPoint.atomId ? firstNumber : secondNumber;
        preserved.endSuperatomAttachmentPointNumber =
          preserved.end === secondPoint.atomId ? secondNumber : firstNumber;
        result.bonds.delete(bondId);
        preservedInternalBonds.set(originalBondEntry.id, preserved);
      }
      internalPoints.add(`${first.id}:${firstNumber}`);
      internalPoints.add(`${second.id}:${secondNumber}`);
    });
  });

  const externalBonds = new Map<number, Bond>();
  const occupied = new Set(internalPoints);
  const resolveEndpoint = (bond: Bond, endpoint: 'begin' | 'end') => {
    const old = roleByAtom.get(bond[endpoint]);
    if (!old) return originalAtomIds.get(bond[endpoint]);
    const replacement = replacements.get(old);
    if (!replacement) return undefined;
    if (bond.type === Bond.PATTERN.TYPE.HYDROGEN) return replacement.atoms[0];
    const number =
      endpoint === 'begin'
        ? bond.beginSuperatomAttachmentPointNumber
        : bond.endSuperatomAttachmentPointNumber;
    const points = old.group
      .getAttachmentPoints()
      .filter(
        (point) =>
          point.atomId === bond[endpoint] &&
          (number === undefined || point.attachmentPointNumber === number),
      );
    const pointNumber =
      points.length === 1 ? points[0].attachmentPointNumber : undefined;
    if (pointNumber === undefined) return undefined;
    const nextPoint = replacement
      .getAttachmentPoints()
      .find((point) => point.attachmentPointNumber === pointNumber);
    const key = `${replacement.id}:${pointNumber}`;
    if (!nextPoint || occupied.has(key)) return undefined;
    return { atom: nextPoint.atomId, number: pointNumber, key };
  };
  original.bonds.forEach((bond, id) => {
    const first = roleByAtom.get(bond.begin);
    const second = roleByAtom.get(bond.end);
    if (!first && !second) return;
    const clonedBondId = originalBondIds.get(id);
    if (clonedBondId === undefined)
      throw new Error('An original RNA preset bond is missing.');
    result.bonds.delete(clonedBondId);
    if (first?.target === second?.target && first && second) return;
    const begin = resolveEndpoint(bond, 'begin');
    const end = resolveEndpoint(bond, 'end');
    if (begin === undefined || end === undefined) return;
    const replacement = bond.clone();
    replacement.begin = typeof begin === 'number' ? begin : begin.atom;
    replacement.end = typeof end === 'number' ? end : end.atom;
    if (typeof begin !== 'number') {
      replacement.beginSuperatomAttachmentPointNumber = begin.number;
      occupied.add(begin.key);
    }
    if (typeof end !== 'number') {
      replacement.endSuperatomAttachmentPointNumber = end.number;
      occupied.add(end.key);
    }
    externalBonds.set(id, replacement);
  });
  originalRoles.forEach(({ group }) => {
    const mappedAtoms = group.atoms.map((id) => originalAtomIds.get(id));
    const copy = [...result.sgroups.values()].find(
      (candidate) =>
        candidate instanceof MonomerMicromolecule &&
        candidate.atoms.length === mappedAtoms.length &&
        candidate.atoms.every((id) => mappedAtoms.includes(id)),
    );
    if (!copy) throw new Error('An original RNA preset component is missing.');
    result.functionalGroups.forEach((functionalGroup, id) => {
      if (functionalGroup.relatedSGroupId === copy.id)
        result.functionalGroups.delete(id);
    });
    result.sGroupDelete(copy.id);
    mappedAtoms.forEach((id) => {
      if (id !== undefined) result.atoms.delete(id);
    });
  });
  let hasRestoredCaps = false;
  componentCanvases.forEach(({ group, structure, atomIdMap, shift }) => {
    const restoredAtoms = new Set<number>();
    group.monomer.monomerItem.attachmentPoints?.forEach((definition, index) => {
      const point = group.getAttachmentPoints()[index];
      if (!point || point.attachmentPointNumber === undefined) {
        throw new Error('An RNA preset attachment point is missing.');
      }
      if (occupied.has(`${group.id}:${point.attachmentPointNumber}`)) return;
      const leavingAtoms = definition.leavingGroup.atoms.length
        ? definition.leavingGroup.atoms
        : getTerminalRGroupBond(group.monomer.monomerItem.struct, definition)
          ? [definition.attachmentAtom]
          : [];
      leavingAtoms.forEach((id) => {
        if (atomIdMap.has(id)) return;
        const sourceAtom = structure.atoms.get(id);
        if (!sourceAtom)
          throw new Error('An RNA preset leaving group atom is missing.');
        const atom = sourceAtom.clone();
        atom.pp = atom.pp.add(shift);
        atom.sgs.add(group.id);
        const atomId = result.atoms.add(atom);
        group.atoms.push(atomId);
        atomIdMap.set(id, atomId);
        restoredAtoms.add(id);
      });
    });
    if (restoredAtoms.size === 0) return;
    structure.bonds.forEach((bond) => {
      if (!restoredAtoms.has(bond.begin) && !restoredAtoms.has(bond.end))
        return;
      if (!atomIdMap.has(bond.begin) || !atomIdMap.has(bond.end)) {
        throw new Error('An RNA preset leaving group bond is missing.');
      }
      result.bonds.add(bond.clone(atomIdMap));
    });
    [...group.getAttachmentPoints()].forEach((point) =>
      group.removeAttachmentPoint(point),
    );
    group.addAttachmentPoints(
      getComponentAttachmentPoints(group.monomer, atomIdMap),
      false,
    );
    hasRestoredCaps = true;
  });
  // Snapshot atoms already include their transforms; apply them only to replacements.
  const transformedComponents = new Struct();
  transformedComponents.atoms = result.atoms;
  transformedComponents.bonds = result.bonds;
  componentCanvases.forEach(({ group }) => {
    const transformation = group.monomer.monomerItem.transformation;
    if (transformation?.rotate || transformation?.flip)
      transformedComponents.sgroups.set(group.id, group);
  });
  if (transformedComponents.sgroups.size)
    transformedComponents.applyMonomersTransformations();
  preservedInternalBonds.forEach((bond, id) =>
    originalBondIds.set(id, result.bonds.add(bond)),
  );
  externalBonds.forEach((bond, id) =>
    originalBondIds.set(id, result.bonds.add(bond)),
  );
  // New monomer members must not reuse component-local fragment IDs.
  componentCanvases.forEach(({ group }) => {
    group.atoms.forEach((id) => {
      const atom = result.atoms.get(id);
      if (!atom) throw new Error('An RNA preset atom is missing.');
      atom.fragment = -1;
    });
  });
  componentCanvases.forEach(({ group, atomIdMap }) => {
    group.monomerAtomIdMap = new Map(atomIdMap);
  });
  const usedFragmentIds = new Set(
    [...result.atoms.values()].map((atom) => atom.fragment),
  );
  for (const fragmentId of result.frags.keys()) {
    if (!usedFragmentIds.has(fragmentId)) result.frags.delete(fragmentId);
  }
  result.initHalfBonds();
  result.initNeighbors();
  if (hasRestoredCaps) {
    result.setImplicitHydrogen(undefined, true);
    result.setStereoLabelsToAtoms();
  }
  result.markFragments();
  result.sGroupsRecalcCrossBonds();
  componentCanvases.forEach(({ originalRole, sourceAtomIdMap, atomIdMap }) => {
    if (!originalRole || !unchangedComponents.has(originalRole.role)) return;
    originalRole.sourceAtoms.forEach((originalId, sourceId) => {
      const serializedId = sourceAtomIdMap.get(sourceId);
      const mappedId =
        serializedId === undefined ? undefined : atomIdMap.get(serializedId);
      if (mappedId !== undefined) originalAtomIds.set(originalId, mappedId);
    });
  });
  original.bonds.forEach((bond, id) => {
    const role = roleByAtom.get(bond.begin);
    if (
      !role ||
      roleByAtom.get(bond.end) !== role ||
      !unchangedComponents.has(role.role)
    )
      return;
    const begin = originalAtomIds.get(bond.begin);
    const end = originalAtomIds.get(bond.end);
    if (begin === undefined || end === undefined) return;
    const mappedId = result.findBondId(begin, end);
    if (mappedId !== null) originalBondIds.set(id, mappedId);
  });
  const originalRgroupAttachmentPointIds = [
    ...original.rgroupAttachmentPoints.keys(),
  ];
  const rgroupAttachmentPointIds = new Map(
    [...result.rgroupAttachmentPoints.keys()].map((id, index) => [
      originalRgroupAttachmentPointIds[index],
      id,
    ]),
  );
  original.highlights.forEach((highlight) => {
    const atoms = highlight.atoms.flatMap((id) => {
      const mappedId = originalAtomIds.get(id);
      return mappedId !== undefined && result.atoms.has(mappedId)
        ? [mappedId]
        : [];
    });
    const bonds = highlight.bonds.flatMap((id) => {
      const mappedId = originalBondIds.get(id);
      return mappedId !== undefined && result.bonds.has(mappedId)
        ? [mappedId]
        : [];
    });
    const rgroupAttachmentPoints = highlight.rgroupAttachmentPoints.flatMap(
      (id) => {
        const mappedId = rgroupAttachmentPointIds.get(id);
        return mappedId === undefined ? [] : [mappedId];
      },
    );
    if (!atoms.length && !bonds.length && !rgroupAttachmentPoints.length)
      return;
    result.highlights.add(
      new Highlight({ ...highlight, atoms, bonds, rgroupAttachmentPoints }),
    );
  });
  return result;
};
