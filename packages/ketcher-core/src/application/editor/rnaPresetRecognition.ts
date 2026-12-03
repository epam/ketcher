import { isEqual, omit } from 'lodash';
import {
  type IKetAttachmentPoint,
  KetConnectionType,
} from 'application/formatters/types/ket';
import { BaseMonomer } from 'domain/entities/BaseMonomer';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { Bond } from 'domain/entities/bond';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { Pile } from 'domain/entities/pile';
import { PolymerBond } from 'domain/entities/PolymerBond';
import { SGroup } from 'domain/entities/sgroup';
import { Struct } from 'domain/entities/struct';
import { KetMonomerClass } from 'domain/constants/monomers';
import { getAttachmentPointLabel } from 'domain/helpers/attachmentPointCalculations';
import { monomerEntityFactory } from 'domain/helpers/monomerEntityFactory';
import { getTerminalRGroupBond } from 'domain/helpers/monomers';
import { moleculeToKet } from 'domain/serializers/ket/toKet/moleculeToKet';
import { setMonomerTemplatePrefix } from 'domain/serializers/ket/helpers';
import { type MonomerItemType, AttachmentPointName } from 'domain/types';
import {
  EditorType,
  type EditorSelection,
  type RnaPresetCanvasTarget,
  type RnaPresetComposition,
  type RnaPresetWizardSource,
} from './editor.types';
import { flipPointByCenter, rotateDelta } from './shared/utils';
import type { IRnaPreset } from './tools/Tool';
import { buildRnaPresetConnections } from './tools/rnaPresetConnections';

export type RnaPresetRecognition = {
  composition: RnaPresetComposition<MonomerItemType>;
  target: RnaPresetCanvasTarget;
  atomIdMaps?: ReadonlyMap<number, ReadonlyMap<number, number>>;
};

type ComponentRole = 'sugar' | 'base' | 'phosphate';
type Component = { id: number; item: MonomerItemType };
type Connection = {
  first: number;
  second: number;
  firstAttachmentPoint?: string;
  secondAttachmentPoint?: string;
  single: boolean;
};

const getRole = (item: MonomerItemType): ComponentRole | undefined => {
  if (
    item.isAmbiguous ||
    item.props.unresolved ||
    item.props.isMicromoleculeFragment
  ) {
    return undefined;
  }
  const [, monomerClass] = monomerEntityFactory(item);
  if (monomerClass === KetMonomerClass.Sugar) return 'sugar';
  if (monomerClass === KetMonomerClass.Phosphate) return 'phosphate';
  if (monomerClass === KetMonomerClass.Base) return 'base';
  return undefined;
};

const connects = (
  connection: Connection,
  first: number,
  firstAttachmentPoint: string,
  second: number,
  secondAttachmentPoint: string,
) =>
  connection.single &&
  ((connection.first === first &&
    connection.firstAttachmentPoint === firstAttachmentPoint &&
    connection.second === second &&
    connection.secondAttachmentPoint === secondAttachmentPoint) ||
    (connection.second === first &&
      connection.secondAttachmentPoint === firstAttachmentPoint &&
      connection.first === second &&
      connection.firstAttachmentPoint === secondAttachmentPoint));

// All five supported graphs have one sugar, one or two other roles, and no cycles.
const recognize = (
  components: readonly Component[],
  connections: readonly Connection[],
  isSequence = false,
): RnaPresetComposition<Component> | undefined => {
  if (components.length < 2 || components.length > 3) return undefined;
  const roles = new Map<ComponentRole, Component>();
  for (const component of components) {
    const role = getRole(component.item);
    if (!role || roles.has(role)) return undefined;
    roles.set(role, component);
  }
  const sugar = roles.get('sugar');
  const base = roles.get('base');
  const phosphate = roles.get('phosphate');
  if (!sugar || (!base && !phosphate)) return undefined;
  const ids = new Set(components.map(({ id }) => id));
  const internal = connections.filter(
    ({ first, second }) => ids.has(first) && ids.has(second),
  );
  if (internal.length !== components.length - 1) return undefined;
  if (
    base &&
    !internal.some((connection) =>
      connects(
        connection,
        sugar.id,
        AttachmentPointName.R3,
        base.id,
        AttachmentPointName.R1,
      ),
    )
  )
    return undefined;
  if (!phosphate) {
    return base ? { sugar, base } : undefined;
  }
  const phosphatePosition = internal.some((connection) =>
    connects(
      connection,
      sugar.id,
      AttachmentPointName.R1,
      phosphate.id,
      AttachmentPointName.R2,
    ),
  )
    ? 'left'
    : 'right';
  if (
    (isSequence && phosphatePosition === 'left') ||
    !internal.some((connection) =>
      connects(
        connection,
        sugar.id,
        phosphatePosition === 'left'
          ? AttachmentPointName.R1
          : AttachmentPointName.R2,
        phosphate.id,
        phosphatePosition === 'left'
          ? AttachmentPointName.R2
          : AttachmentPointName.R1,
      ),
    )
  )
    return undefined;
  return {
    sugar,
    ...(base && { base }),
    phosphate,
    phosphatePosition,
  };
};

const mapComposition = <T>(
  composition: RnaPresetComposition<Component>,
  value: (component: Component) => T,
): RnaPresetComposition<T> => {
  if (!composition.phosphate) {
    return { sugar: value(composition.sugar), base: value(composition.base) };
  }
  return {
    sugar: value(composition.sugar),
    ...(composition.base && { base: value(composition.base) }),
    phosphate: value(composition.phosphate),
    phosphatePosition: composition.phosphatePosition,
  };
};

const getMacroConnections = (manager: DrawingEntitiesManager): Connection[] =>
  [...manager.polymerBonds.values()].flatMap((bond) =>
    bond.secondMonomer
      ? [
          {
            first: bond.firstMonomer.id,
            second: bond.secondMonomer.id,
            firstAttachmentPoint: bond.firstMonomerAttachmentPoint,
            secondAttachmentPoint: bond.secondMonomerAttachmentPoint,
            single: !(bond instanceof HydrogenBond),
          },
        ]
      : [],
  );

const getMacroComponents = (manager: DrawingEntitiesManager): Component[] =>
  manager.monomersArray
    .filter((monomer) => !(monomer instanceof AmbiguousMonomer))
    .map((monomer) => ({ id: monomer.id, item: monomer.monomerItem }));

export const recognizeMacroRnaPreset = (
  manager: DrawingEntitiesManager,
  isSequence: boolean,
  sequenceMonomers: readonly BaseMonomer[] = [],
): RnaPresetRecognition | undefined => {
  const monomers = [
    ...new Set([...manager.selectedMonomers, ...sequenceMonomers]),
  ];
  const ids = new Set(monomers.map(({ id }) => id));
  if (
    manager.selectedEntitiesArr.some((entity) =>
      entity instanceof BaseMonomer
        ? entity instanceof AmbiguousMonomer
        : !(entity instanceof PolymerBond || entity instanceof HydrogenBond) ||
          !ids.has(entity.firstMonomer.id) ||
          !entity.secondMonomer ||
          !ids.has(entity.secondMonomer.id),
    )
  )
    return undefined;
  const components = monomers.map((monomer) => ({
    id: monomer.id,
    item: monomer.monomerItem,
  }));
  const connections = getMacroConnections(manager);
  const recognized = recognize(components, connections, isSequence);
  return recognized
    ? {
        composition: mapComposition(recognized, ({ item }) => item),
        target: {
          editorType: EditorType.Macromolecules,
          monomerIds: mapComposition(recognized, ({ id }) => id),
        },
      }
    : undefined;
};

const getMicroGroups = (struct: Struct) =>
  [...struct.sgroups.entries()].filter(
    (entry): entry is [number, MonomerMicromolecule] =>
      entry[1] instanceof MonomerMicromolecule &&
      !(entry[1].monomer instanceof AmbiguousMonomer),
  );

const indexBondsByAtom = (struct: Struct) => {
  const bondsByAtom = new Map<number, Bond[]>();
  for (const bond of struct.bonds.values()) {
    for (const atomId of [bond.begin, bond.end]) {
      const bonds = bondsByAtom.get(atomId) ?? [];
      bonds.push(bond);
      bondsByAtom.set(atomId, bonds);
    }
  }
  return bondsByAtom;
};

const indexMicroCanvas = (struct: Struct) => {
  const groups = getMicroGroups(struct);
  const groupsByAtom = new Map<number, typeof groups>();
  for (const entry of groups) {
    for (const atomId of SGroup.getAtoms(struct, entry[1])) {
      const entries = groupsByAtom.get(atomId) ?? [];
      entries.push(entry);
      groupsByAtom.set(atomId, entries);
    }
  }
  let bondsByAtom: Map<number, Bond[]> | undefined;
  return {
    groups,
    groupsByAtom,
    getBondsByAtom: () => (bondsByAtom ??= indexBondsByAtom(struct)),
  };
};

const getMicroConnections = (
  groupsByAtom: ReturnType<typeof indexMicroCanvas>['groupsByAtom'],
  bonds: Iterable<Bond>,
): Connection[] => {
  const getAttachmentPoint = (
    group: MonomerMicromolecule,
    atomId: number,
    number?: number,
  ) => {
    const points = group.getAttachmentPoints();
    const point =
      number === undefined
        ? points.filter((point) => point.atomId === atomId)
        : points.filter(
            (point) =>
              point.attachmentPointNumber === number && point.atomId === atomId,
          );
    return point.length === 1 && point[0].attachmentPointNumber !== undefined
      ? getAttachmentPointLabel(point[0].attachmentPointNumber)
      : undefined;
  };
  return [...bonds].flatMap((bond) => {
    const first = groupsByAtom.get(bond.begin)?.at(-1);
    const second = groupsByAtom.get(bond.end)?.at(-1);
    if (!first || !second || first[0] === second[0]) return [];
    return [
      {
        first: first[0],
        second: second[0],
        firstAttachmentPoint: getAttachmentPoint(
          first[1],
          bond.begin,
          bond.beginSuperatomAttachmentPointNumber,
        ),
        secondAttachmentPoint: getAttachmentPoint(
          second[1],
          bond.end,
          bond.endSuperatomAttachmentPointNumber,
        ),
        single: bond.type === Bond.PATTERN.TYPE.SINGLE,
      },
    ];
  });
};

const getMicroComponent = (
  struct: Struct,
  id: number,
  group: MonomerMicromolecule,
  bondsByAtom: ReadonlyMap<number, Bond[]>,
): (Component & { atomIdMap: ReadonlyMap<number, number> }) | undefined => {
  const atomIds = SGroup.getAtoms(struct, group);
  if (!atomIds.length || atomIds.some((atomId) => !struct.atoms.has(atomId)))
    return undefined;
  const atomIdMap = new Map<number, number>();
  const componentStruct = struct.mergeInto(
    new Struct(),
    new Pile(atomIds),
    null,
    true,
    false,
    atomIdMap,
    new Pile(),
    new Pile(),
    new Pile(),
    new Pile(),
    new Pile(),
  );
  componentStruct.enableInitiallySelected();
  [...componentStruct.sgroups.entries()].forEach(([id, group]) => {
    if (group instanceof MonomerMicromolecule) {
      componentStruct.functionalGroups.forEach((functionalGroup, groupId) => {
        if (functionalGroup.relatedSGroup === group) {
          componentStruct.functionalGroups.delete(groupId);
        }
      });
      componentStruct.sGroupDelete(id);
    }
  });
  const attachmentPoints: IKetAttachmentPoint[] = [];
  const sourceItem = group.monomer.monomerItem;
  const center = group.pp;
  const { flip, rotate } = sourceItem.transformation ?? {};
  if (center && (flip || rotate)) {
    // Undo the canvas transform before restoring caps from the template.
    componentStruct.atoms.forEach((atom) => {
      if (flip) atom.pp = atom.pp.add(flipPointByCenter(atom.pp, center, flip));
      if (rotate) atom.pp = atom.pp.add(rotateDelta(atom.pp, center, -rotate));
    });
    if (flip) {
      const { TYPE, STEREO } = Bond.PATTERN;
      componentStruct.bonds.forEach((bond) => {
        if (bond.type !== TYPE.SINGLE) return;
        if (bond.stereo === STEREO.UP) bond.stereo = STEREO.DOWN;
        else if (bond.stereo === STEREO.DOWN) bond.stereo = STEREO.UP;
      });
    }
  }
  const { attachmentPointsList } =
    BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
      sourceItem.attachmentPoints ?? [],
    );
  // Unmapped ordinary wizard groups retain all template atoms in source order.
  const sourceToLiveAtomIds =
    group.monomerAtomIdMap ??
    new Map(
      sourceItem.struct.atoms.size === atomIds.length
        ? [...sourceItem.struct.atoms.keys()].map((sourceId, index) => [
            sourceId,
            atomIds[index],
          ])
        : [],
    );
  const sourceToComponentAtomIds = new Map(
    [...sourceToLiveAtomIds].flatMap(([sourceId, liveId]) => {
      const componentId = atomIdMap.get(liveId);
      return componentId === undefined
        ? []
        : [[sourceId, componentId] as const];
    }),
  );
  for (const point of group.getAttachmentPoints()) {
    const attachmentAtom = atomIdMap.get(point.atomId);
    if (
      point.attachmentPointNumber === undefined ||
      attachmentAtom === undefined
    )
      return undefined;
    const name = getAttachmentPointLabel(point.attachmentPointNumber);
    const sourcePointIndex = attachmentPointsList.indexOf(name);
    const sourcePoint = sourceItem.attachmentPoints?.[sourcePointIndex];
    const terminalBond =
      sourcePoint && getTerminalRGroupBond(sourceItem.struct, sourcePoint);
    const sourceAttachmentId =
      terminalBond && sourcePoint
        ? terminalBond.begin === sourcePoint.attachmentAtom
          ? terminalBond.end
          : terminalBond.begin
        : sourcePoint?.attachmentAtom;
    const sourceLeavingAtomIds = sourcePoint
      ? terminalBond
        ? [sourcePoint.attachmentAtom]
        : sourcePoint.leavingGroup.atoms
      : [];
    const occupied = bondsByAtom.get(point.atomId)?.some((bond) => {
      if (bond.type === Bond.PATTERN.TYPE.HYDROGEN) return false;
      const other =
        bond.begin === point.atomId
          ? bond.end
          : bond.end === point.atomId
            ? bond.begin
            : undefined;
      if (other === undefined || atomIdMap.has(other)) return false;
      const number =
        bond.begin === point.atomId
          ? bond.beginSuperatomAttachmentPointNumber
          : bond.endSuperatomAttachmentPointNumber;
      return number === undefined
        ? group
            .getAttachmentPoints()
            .filter(({ atomId }) => atomId === point.atomId).length === 1
        : number === point.attachmentPointNumber;
    });
    let recoveredLeaving: number | undefined;
    if (
      point.leaveAtomId === undefined &&
      sourcePoint &&
      occupied &&
      sourceAttachmentId !== undefined &&
      sourceToLiveAtomIds.get(sourceAttachmentId) === point.atomId &&
      sourceLeavingAtomIds.every((id) => !sourceToComponentAtomIds.has(id))
    ) {
      const sourceAttachment = sourceItem.struct.atoms.get(sourceAttachmentId);
      const attachment = componentStruct.atoms.get(attachmentAtom);
      if (!sourceAttachment || !attachment) return undefined;
      const shift = attachment.pp.sub(sourceAttachment.pp);
      sourceLeavingAtomIds.forEach((id) => {
        const sourceAtom = sourceItem.struct.atoms.get(id);
        if (!sourceAtom) return;
        const atom = sourceAtom.clone();
        atom.pp = atom.pp.add(shift);
        atom.sgs.clear();
        sourceToComponentAtomIds.set(id, componentStruct.atoms.add(atom));
      });
      sourceItem.struct.bonds.forEach((bond) => {
        if (
          (sourceLeavingAtomIds.includes(bond.begin) ||
            sourceLeavingAtomIds.includes(bond.end)) &&
          sourceToComponentAtomIds.has(bond.begin) &&
          sourceToComponentAtomIds.has(bond.end)
        ) {
          componentStruct.bonds.add(bond.clone(sourceToComponentAtomIds));
        }
      });
      recoveredLeaving = sourceToComponentAtomIds.get(sourceLeavingAtomIds[0]);
    }
    const leavingAtom =
      point.leaveAtomId === undefined
        ? recoveredLeaving
        : atomIdMap.get(point.leaveAtomId);
    const sourceLeavingAtoms = sourcePoint?.leavingGroup.atoms.map((id) =>
      sourceToComponentAtomIds.get(id),
    );
    const leavingAtoms =
      sourceLeavingAtoms?.every((id): id is number => id !== undefined) &&
      sourceLeavingAtoms[0] === leavingAtom
        ? sourceLeavingAtoms
        : leavingAtom === undefined
          ? []
          : [leavingAtom];
    attachmentPoints.push({
      ...sourcePoint,
      label: name,
      attachmentAtom:
        terminalBond && recoveredLeaving !== undefined
          ? recoveredLeaving
          : attachmentAtom,
      leavingGroup: {
        atoms:
          terminalBond && recoveredLeaving !== undefined ? [] : leavingAtoms,
      },
    });
  }
  const attachmentPointOrder = new Map<string, number>(
    attachmentPointsList.map((name, index) => [name, index]),
  );
  attachmentPoints.sort(
    (first, second) =>
      (attachmentPointOrder.get(first.label ?? '') ??
        attachmentPointOrder.size) -
      (attachmentPointOrder.get(second.label ?? '') ??
        attachmentPointOrder.size),
  );
  // Cap removal changes insertion order; exact comparison still follows source order.
  const orderedAtomIds = new Set(
    [...sourceItem.struct.atoms.keys()].flatMap((id) => {
      const componentId = sourceToComponentAtomIds.get(id);
      return componentId === undefined ? [] : [componentId];
    }),
  );
  const actualAtoms = new Map(componentStruct.atoms);
  actualAtoms.forEach((_, id) => orderedAtomIds.add(id));
  componentStruct.atoms.clear();
  orderedAtomIds.forEach((id) => {
    const atom = actualAtoms.get(id);
    if (atom) componentStruct.atoms.set(id, atom);
  });
  const orderedBondIds = new Set<number>();
  sourceItem.struct.bonds.forEach((bond) => {
    const begin = sourceToComponentAtomIds.get(bond.begin);
    const end = sourceToComponentAtomIds.get(bond.end);
    if (begin === undefined || end === undefined) return;
    const id = componentStruct.findBondId(begin, end);
    if (id !== null) orderedBondIds.add(id);
  });
  const actualBonds = new Map(componentStruct.bonds);
  actualBonds.forEach((_, id) => orderedBondIds.add(id));
  componentStruct.bonds.clear();
  orderedBondIds.forEach((id) => {
    const bond = actualBonds.get(id);
    if (bond) componentStruct.bonds.set(id, bond);
  });
  const normalizedIds = new Map<number, number>();
  const normalizedStruct = componentStruct.clone(
    null,
    null,
    true,
    normalizedIds,
  );
  return {
    id,
    atomIdMap: new Map(
      [...atomIdMap].flatMap(([liveId, componentId]) => {
        const normalizedId = normalizedIds.get(componentId);
        return normalizedId === undefined
          ? []
          : [[normalizedId, liveId] as const];
      }),
    ),
    item: {
      ...sourceItem,
      props: { ...sourceItem.props },
      struct: normalizedStruct,
      attachmentPoints: attachmentPoints.map((point) => ({
        ...point,
        attachmentAtom:
          normalizedIds.get(point.attachmentAtom) ?? point.attachmentAtom,
        leavingGroup: {
          atoms: point.leavingGroup.atoms.flatMap((id) => {
            const normalizedId = normalizedIds.get(id);
            return normalizedId === undefined ? [] : [normalizedId];
          }),
        },
      })),
    },
  };
};

const recognizeMicroSelection = (
  struct: Struct,
  selection: EditorSelection | null,
  getIndex: () => ReturnType<typeof indexMicroCanvas>,
): RnaPresetRecognition | undefined => {
  if (
    !selection ||
    Object.entries(selection).some(
      ([key, ids]) =>
        ids?.length &&
        ![
          'atoms',
          'bonds',
          'sgroups',
          'frags',
          'enhancedFlags',
          'rgroupAttachmentPoints',
        ].includes(key),
    )
  )
    return undefined;
  const selectedGroups = new Set(selection.sgroups);
  const selectedAtoms = new Set(selection.atoms);
  for (const id of selectedGroups) {
    const group = struct.sgroups.get(id);
    if (!(group instanceof MonomerMicromolecule)) return undefined;
    const atoms = SGroup.getAtoms(struct, group);
    if (
      group.isExpanded() &&
      atoms.some((id) => selectedAtoms.has(id)) &&
      !atoms.every((id) => selectedAtoms.has(id))
    )
      return undefined;
    atoms.forEach((id) => selectedAtoms.add(id));
  }
  if (!selectedAtoms.size || !struct.sgroups.size) return undefined;
  const { groupsByAtom, getBondsByAtom } = getIndex();
  const candidateGroups = new Set(
    [...selectedAtoms].flatMap((atomId) => groupsByAtom.get(atomId) ?? []),
  );
  if (candidateGroups.size < 2 || candidateGroups.size > 3) return undefined;
  const coveredAtoms = new Set<number>();
  for (const [, group] of candidateGroups) {
    const atoms = SGroup.getAtoms(struct, group);
    if (!atoms.every((id) => selectedAtoms.has(id))) return undefined;
    atoms.forEach((id) => coveredAtoms.add(id));
  }
  if ([...selectedAtoms].some((id) => !coveredAtoms.has(id))) return undefined;
  if (
    [...(selection.frags ?? []), ...(selection.enhancedFlags ?? [])].some(
      (id) => {
        const atoms = [...struct.atoms.entries()].filter(
          ([, atom]) => atom.fragment === id,
        );
        return atoms.some(([id]) => !coveredAtoms.has(id));
      },
    )
  )
    return undefined;
  if (
    selection.rgroupAttachmentPoints?.some((id) => {
      const point = struct.rgroupAttachmentPoints.get(id);
      return !point || !coveredAtoms.has(point.atomId);
    })
  )
    return undefined;
  if (
    selection.bonds?.some((id) => {
      const bond = struct.bonds.get(id);
      return (
        !bond || !coveredAtoms.has(bond.begin) || !coveredAtoms.has(bond.end)
      );
    })
  )
    return undefined;
  const components: Component[] = [];
  const atomIdMaps = new Map<number, ReadonlyMap<number, number>>();
  const bondsByAtom = getBondsByAtom();
  for (const [id, group] of candidateGroups) {
    const component = getMicroComponent(struct, id, group, bondsByAtom);
    if (!component) return undefined;
    components.push(component);
    atomIdMaps.set(id, component.atomIdMap);
  }
  const bonds = new Set(
    [...coveredAtoms].flatMap((atomId) => bondsByAtom.get(atomId) ?? []),
  );
  const connections = getMicroConnections(groupsByAtom, bonds);
  const recognized = recognize(components, connections);
  return recognized
    ? {
        composition: mapComposition(recognized, ({ item }) => item),
        target: {
          editorType: EditorType.Micromolecules,
          sgroupIds: mapComposition(recognized, ({ id }) => id),
        },
        atomIdMaps,
      }
    : undefined;
};

/** Reuses canvas indexes while recognizing selections in one unchanged structure. */
export const createMicroRnaPresetRecognizer = (struct: Struct) => {
  let index: ReturnType<typeof indexMicroCanvas> | undefined;
  const getIndex = () => (index ??= indexMicroCanvas(struct));
  return (selection: EditorSelection | null) =>
    recognizeMicroSelection(struct, selection, getIndex);
};

export const recognizeMicroRnaPreset = (
  struct: Struct,
  selection: EditorSelection | null,
) => createMicroRnaPresetRecognizer(struct)(selection);

const componentDefinition = (item: MonomerItemType) => {
  const atomIdMap = new Map<number, number>();
  const struct = item.struct.clone(null, null, true, atomIdMap);
  const molecule = moleculeToKet(struct);
  const { attachmentPointsList } =
    BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
      item.attachmentPoints ?? [],
    );
  return {
    label: item.label,
    props: item.props,
    atoms: molecule.atoms.map((atom) => omit(atom, ['location', 'selected'])),
    bonds: molecule.bonds?.map((bond) => omit(bond, ['selected'])) ?? [],
    sgroups: molecule.sgroups?.map((group) => omit(group, ['expanded'])) ?? [],
    attachmentPoints: item.attachmentPoints?.map((point, index) => ({
      ...point,
      label: attachmentPointsList[index],
      attachmentAtom: atomIdMap.get(point.attachmentAtom),
      leavingGroup: {
        atoms: point.leavingGroup.atoms.map((id) => atomIdMap.get(id)),
      },
    })),
  };
};

export const hasSameRnaPresetComponent = (
  first: MonomerItemType,
  second: MonomerItemType,
): boolean =>
  first === second ||
  (first.props.id === second.props.id &&
    isEqual(componentDefinition(first), componentDefinition(second)));

export const hasSameRnaPresetComposition = (
  first: RnaPresetComposition<MonomerItemType>,
  second: RnaPresetComposition<MonomerItemType>,
): boolean =>
  first.phosphatePosition === second.phosphatePosition &&
  (['sugar', 'base', 'phosphate'] as const).every((role) => {
    const firstItem = first[role];
    const secondItem = second[role];
    return firstItem && secondItem
      ? hasSameRnaPresetComponent(firstItem, secondItem)
      : firstItem === secondItem;
  });

export const getLibraryComposition = (preset: IRnaPreset) => {
  const items = [preset.sugar, preset.base, preset.phosphate].filter(
    (item): item is MonomerItemType => item !== undefined,
  );
  if (items.some((item) => !getRole(item))) return undefined;
  const components = items.map((item, id) => ({ id, item }));
  const connections = (
    preset.connections ??
    buildRnaPresetConnections(preset, preset.phosphatePosition)
  ).map((connection) => ({
    first: items.findIndex(
      (item) =>
        setMonomerTemplatePrefix(item.props.id ?? '') ===
        connection.endpoint1.templateId,
    ),
    second: items.findIndex(
      (item) =>
        setMonomerTemplatePrefix(item.props.id ?? '') ===
        connection.endpoint2.templateId,
    ),
    firstAttachmentPoint: connection.endpoint1.attachmentPointId,
    secondAttachmentPoint: connection.endpoint2.attachmentPointId,
    single: connection.connectionType === KetConnectionType.SINGLE,
  }));
  if (connections.some(({ first, second }) => first < 0 || second < 0))
    return undefined;
  const recognized = recognize(components, connections);
  return recognized &&
    (!preset.phosphatePosition ||
      preset.phosphatePosition === recognized.phosphatePosition)
    ? mapComposition(recognized, ({ item }) => item)
    : undefined;
};

export const findExactRnaPreset = (
  composition: RnaPresetComposition<MonomerItemType>,
  presets: readonly IRnaPreset[],
): RnaPresetWizardSource | undefined => {
  const matches = presets.filter((preset) => {
    const candidate = getLibraryComposition(preset);
    return candidate && hasSameRnaPresetComposition(composition, candidate);
  });
  const key = (preset: IRnaPreset) =>
    preset.id ? `id:${preset.id}` : `name:${preset.name}`;
  matches.sort((first, second) =>
    key(first) < key(second) ? -1 : key(first) > key(second) ? 1 : 0,
  );
  const match = matches[0];
  if (!match?.name) return undefined;
  return {
    id: match.id ?? key(match),
    properties: {
      ...omit(match, [
        'id',
        'base',
        'sugar',
        'phosphate',
        'phosphatePosition',
        'connections',
      ]),
      name: match.name,
    },
  };
};

const findTargets = (
  components: readonly Component[],
  connections: readonly Connection[],
  source: RnaPresetComposition<MonomerItemType>,
): RnaPresetComposition<number>[] => {
  const targets: RnaPresetComposition<number>[] = [];
  const componentById = new Map(
    components.map((component) => [component.id, component]),
  );
  const connectionIndicesById = new Map<number, number[]>();
  connections.forEach(({ first, second }, index) => {
    for (const id of first === second ? [first] : [first, second]) {
      const indices = connectionIndicesById.get(id) ?? [];
      indices.push(index);
      connectionIndicesById.set(id, indices);
    }
  });
  for (const sugar of components.filter(
    ({ item }) => getRole(item) === 'sugar',
  )) {
    const candidate = [sugar];
    const sugarConnections = (connectionIndicesById.get(sugar.id) ?? []).map(
      (index) => connections[index],
    );
    for (const role of ['base', 'phosphate'] as const) {
      if (!source[role]) continue;
      const connection = sugarConnections.find((connection) => {
        const neighborId =
          connection.first === sugar.id ? connection.second : connection.first;
        const neighbor = componentById.get(neighborId);
        return (
          neighbor &&
          getRole(neighbor.item) === role &&
          connects(
            connection,
            sugar.id,
            role === 'base'
              ? AttachmentPointName.R3
              : source.phosphatePosition === 'left'
                ? AttachmentPointName.R1
                : AttachmentPointName.R2,
            neighborId,
            role === 'phosphate' && source.phosphatePosition === 'left'
              ? AttachmentPointName.R2
              : AttachmentPointName.R1,
          )
        );
      });
      const neighbor =
        connection &&
        componentById.get(
          connection.first === sugar.id ? connection.second : connection.first,
        );
      if (neighbor) candidate.push(neighbor);
    }
    const candidateIds = new Set(candidate.map(({ id }) => id));
    const candidateConnections = [
      ...new Set(
        candidate.flatMap(({ id }) => connectionIndicesById.get(id) ?? []),
      ),
    ]
      .sort((first, second) => first - second)
      .map((index) => connections[index])
      .filter(
        ({ first, second }) =>
          candidateIds.has(first) && candidateIds.has(second),
      );
    const recognized = recognize(candidate, candidateConnections);
    if (
      recognized &&
      hasSameRnaPresetComposition(
        source,
        mapComposition(recognized, ({ item }) => item),
      )
    )
      targets.push(mapComposition(recognized, ({ id }) => id));
  }
  return targets;
};

export const findMacroRnaPresetTargets = (
  manager: DrawingEntitiesManager,
  composition: RnaPresetComposition<MonomerItemType>,
): RnaPresetCanvasTarget[] =>
  findTargets(
    getMacroComponents(manager),
    getMacroConnections(manager),
    composition,
  ).map((monomerIds) => ({
    editorType: EditorType.Macromolecules,
    monomerIds,
  }));

export const findMicroRnaPresetTargets = (
  struct: Struct,
  composition: RnaPresetComposition<MonomerItemType>,
): RnaPresetCanvasTarget[] => {
  const { groups, groupsByAtom, getBondsByAtom } = indexMicroCanvas(struct);
  const components = groups.flatMap(([id, group]) => {
    if (!getRole(group.monomer.monomerItem)) return [];
    const component = getMicroComponent(struct, id, group, getBondsByAtom());
    return component ? [component] : [];
  });
  return findTargets(
    components,
    getMicroConnections(groupsByAtom, struct.bonds.values()),
    composition,
  ).map((sgroupIds) => ({ editorType: EditorType.Micromolecules, sgroupIds }));
};
