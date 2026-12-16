import {
  BaseMonomer,
  Bond,
  type CoreEditor,
  type EditorType,
  findExactRnaPreset,
  getLibraryComposition,
  getTerminalRGroupBond,
  hasSameRnaPresetComposition,
  type IKetAttachmentPoint,
  type IRnaPreset,
  type MonomerItemType,
  type RnaPresetComponentInitialValues,
  type RnaPresetComposition,
  type RnaPresetCreationWizardRequest,
  type RnaPresetComponentKey,
} from 'ketcher-core';
import { cloneDeep, isEqual } from 'lodash';
import { getPresets } from './getPreset';
import { getCachedCustomRnaPresets } from './manipulateCachedRnaPresets';

export const getRnaPresetRecognition = (
  editor: CoreEditor,
  editorType = editor._type,
) => {
  const recognition = editor.getSelectedRnaPreset(editorType);
  if (!recognition) return undefined;
  const presets = [
    ...getPresets(
      editor.monomersLibrary,
      editor.defaultRnaPresetsLibraryItems.filter((preset) => !preset.hidden),
      true,
      editor.monomersLibraryParsedJson,
    ),
    ...getPresets(
      editor.monomersLibrary,
      getCachedCustomRnaPresets() ?? [],
      false,
      editor.monomersLibraryParsedJson,
    ),
  ];
  return {
    ...recognition,
    sourcePreset: findExactRnaPreset(recognition.composition, presets),
  };
};

const getComponentInitialValues = (
  item: MonomerItemType,
): RnaPresetComponentInitialValues | undefined => {
  const points = item.attachmentPoints;
  if (!points?.length || !item.struct.atoms.size) return undefined;
  const atomIdMap = new Map<number, number>();
  const struct = item.struct.clone(null, null, true, atomIdMap);
  const { attachmentPointsList } =
    BaseMonomer.getAttachmentPointDictFromMonomerDefinition(points);
  const assignedAttachmentPoints = new Map<
    (typeof attachmentPointsList)[number],
    readonly [number, number]
  >();
  const attachmentPoints: IKetAttachmentPoint[] = [];

  for (const [index, point] of points.entries()) {
    const name = attachmentPointsList[index];
    const attachmentAtom = atomIdMap.get(point.attachmentAtom);
    const leavingAtoms: number[] = [];
    for (const id of point.leavingGroup.atoms) {
      const leavingAtom = atomIdMap.get(id);
      if (leavingAtom === undefined || leavingAtom === attachmentAtom)
        return undefined;
      leavingAtoms.push(leavingAtom);
    }
    let assignedAttachmentAtom = attachmentAtom;
    let leavingAtom = leavingAtoms[0];
    if (leavingAtom === undefined && attachmentAtom !== undefined) {
      // Terminal R# templates use the placeholder as the attachment atom.
      const bond = getTerminalRGroupBond(struct, { ...point, attachmentAtom });
      if (!bond) return undefined;
      leavingAtom = attachmentAtom;
      assignedAttachmentAtom =
        bond.begin === attachmentAtom ? bond.end : bond.begin;
    }
    if (
      !name ||
      assignedAttachmentPoints.has(name) ||
      attachmentAtom === undefined ||
      assignedAttachmentAtom === undefined ||
      leavingAtom === undefined ||
      new Set(leavingAtoms).size !== leavingAtoms.length ||
      ![...struct.bonds.values()].some(
        (bond) =>
          bond.type === Bond.PATTERN.TYPE.SINGLE &&
          ((bond.begin === assignedAttachmentAtom &&
            bond.end === leavingAtom) ||
            (bond.end === assignedAttachmentAtom &&
              bond.begin === leavingAtom)),
      )
    )
      return undefined;
    assignedAttachmentPoints.set(name, [assignedAttachmentAtom, leavingAtom]);
    attachmentPoints.push({
      ...cloneDeep(point),
      attachmentAtom,
      leavingGroup: { atoms: leavingAtoms },
    });
  }

  return {
    monomerItem: {
      ...item,
      props: cloneDeep(item.props),
      struct,
      attachmentPoints,
    },
    assignedAttachmentPoints,
  };
};

const getPresetInitialValues = (
  composition: RnaPresetComposition<MonomerItemType>,
): RnaPresetCreationWizardRequest['initialValues'] | undefined => {
  const component = (role: RnaPresetComponentKey) => {
    const item = composition[role];
    return item ? getComponentInitialValues(item) : undefined;
  };
  const sugar = component('sugar');
  const base = component('base');
  if (!sugar || (composition.base && !base)) return undefined;
  if (composition.phosphate) {
    const phosphate = component('phosphate');
    return phosphate
      ? {
          sugar,
          ...(base ? { base } : {}),
          phosphate,
          phosphatePosition: composition.phosphatePosition,
        }
      : undefined;
  }
  return base ? { sugar, base } : undefined;
};

export const getRnaPresetCreationWizardRequest = (
  editor: CoreEditor,
  editorType: EditorType,
  mode: 'create' | 'instance' | 'all',
  opened: NonNullable<ReturnType<typeof getRnaPresetRecognition>>,
): RnaPresetCreationWizardRequest | undefined => {
  const current = getRnaPresetRecognition(editor, editorType);
  if (
    !current ||
    !isEqual(current.target, opened.target) ||
    !isEqual(current.sourcePreset, opened.sourcePreset) ||
    !hasSameRnaPresetComposition(current.composition, opened.composition)
  )
    return undefined;
  const initialValues = getPresetInitialValues(current.composition);
  if (!initialValues) return undefined;
  if (mode === 'create') {
    return current.sourcePreset
      ? undefined
      : {
          kind: 'preset',
          origin: 'canvas',
          mode,
          initialValues,
          targets: [current.target],
        };
  }
  if (!current.sourcePreset) return undefined;
  if (mode === 'instance') {
    return {
      kind: 'preset',
      origin: 'canvas',
      mode,
      initialValues,
      sourcePreset: current.sourcePreset,
      targets: [current.target],
    };
  }
  const [first, ...rest] = editor.findRnaPresetTargets(
    current.composition,
    editorType,
  );
  return first
    ? {
        kind: 'preset',
        origin: 'canvas',
        mode,
        initialValues,
        sourcePreset: current.sourcePreset,
        targets: [first, ...rest],
      }
    : undefined;
};

export const getLibraryRnaPresetCreationWizardRequest = (
  editor: CoreEditor,
  editorType: EditorType,
  mode: 'library' | 'duplicate',
  preset: IRnaPreset,
): RnaPresetCreationWizardRequest | undefined => {
  const composition = getLibraryComposition(preset);
  if (!composition) return undefined;
  const sourcePreset = findExactRnaPreset(composition, [preset]);
  const initialValues = getPresetInitialValues(composition);
  if (!sourcePreset || !initialValues) return undefined;
  return mode === 'duplicate'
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
        origin: 'library',
        mode,
        initialValues,
        sourcePreset,
        targets: editor.findRnaPresetTargets(composition, editorType),
      };
};
