import {
  AttachmentPointName,
  type BaseMonomer,
  getMonomerTemplateReferenceFromMonomerItem,
  type MonomerCreationInitialValues,
  type MonomerItemType,
  KetMonomerClass,
  KetTemplateType,
  type MonomerMicromolecule,
  type Struct,
  Vec2,
} from 'ketcher-core';
import type {
  AssignedAttachmentPointsByMonomerType,
  WizardState,
} from './MonomerCreationWizard.types';
import {
  getMonomerPropertyVisibility,
  isNaturalAnalogueRequired,
} from './MonomerCreationWizardFields.utils';

const COPY_SUFFIX = '_Copy';

const getCopiedValue = (value?: string) =>
  value ? `${value}${COPY_SUFFIX}` : '';

const getInitialValues = (
  monomer: BaseMonomer | MonomerItemType,
  shouldAppendCopySuffix: boolean,
): MonomerCreationInitialValues => {
  const { label, props } =
    'monomerItem' in monomer ? monomer.monomerItem : monomer;
  const type = props.MonomerClass ?? KetMonomerClass.CHEM;
  const symbol = props.MonomerCode ?? label;
  const name = props.MonomerFullName ?? props.Name ?? symbol;
  const naturalAnalogue = isNaturalAnalogueRequired(type)
    ? props.MonomerNaturalAnalogCode
    : '';
  const getValue = shouldAppendCopySuffix
    ? getCopiedValue
    : (value?: string) => value ?? '';
  const position =
    'position' in monomer && monomer.position
      ? { position: new Vec2(monomer.position) }
      : {};
  const { displayHelmAlias, displayBilnAlias } =
    getMonomerPropertyVisibility(type);

  return {
    type,
    symbol: getValue(symbol),
    name: getValue(name),
    naturalAnalogue,
    aliasHELM: displayHelmAlias ? getValue(props.aliasHELM) : '',
    aliasBILN: displayBilnAlias ? getValue(props.aliasBILN) : '',
    originalType: type,
    originalSymbol: symbol,
    ...position,
  };
};

export const getEditInstanceInitialValues = (
  monomer: BaseMonomer | MonomerItemType,
): MonomerCreationInitialValues => {
  return {
    ...getInitialValues(monomer, true),
    editMode: 'instance',
  };
};

const sortAttachmentPoints = (attachmentPoints: AttachmentPointName[]) =>
  [...attachmentPoints].sort((firstAttachmentPoint, secondAttachmentPoint) => {
    const firstNumber = Number(firstAttachmentPoint.slice(1));
    const secondNumber = Number(secondAttachmentPoint.slice(1));

    return firstNumber - secondNumber;
  });

type MonomersLibraryParsedJson = {
  root?: { templates?: Array<{ $ref?: string }> };
  [templateRef: string]: unknown;
};

type RnaComponentTemplateRef = { $ref?: string; class?: string };

type MonomerTemplate = {
  class?: string;
};

type RnaPresetTemplate = {
  type?: string;
  class?: string;
  templates?: RnaComponentTemplateRef[];
  connections?: Array<{
    endpoint1?: { templateId?: string; attachmentPointId?: string };
    endpoint2?: { templateId?: string; attachmentPointId?: string };
  }>;
};

const getTemplateClass = (
  templateRef: RnaComponentTemplateRef,
  monomersLibraryParsedJson: MonomersLibraryParsedJson,
) => {
  const template = monomersLibraryParsedJson[templateRef.$ref ?? ''] as
    | MonomerTemplate
    | undefined;

  return templateRef.class ?? template?.class;
};

const addDefaultRnaPresetAttachmentPoints = (
  componentTypes: Set<string | undefined>,
  editedMonomerType: KetMonomerClass,
  necessaryAttachmentPoints: Set<AttachmentPointName>,
) => {
  if (
    editedMonomerType === KetMonomerClass.Base &&
    componentTypes.has(KetMonomerClass.Sugar)
  ) {
    necessaryAttachmentPoints.add(AttachmentPointName.R1);
  }

  if (editedMonomerType === KetMonomerClass.Sugar) {
    if (componentTypes.has(KetMonomerClass.Phosphate)) {
      necessaryAttachmentPoints.add(AttachmentPointName.R1);
    }

    if (componentTypes.has(KetMonomerClass.Base)) {
      necessaryAttachmentPoints.add(AttachmentPointName.R3);
    }
  }

  if (
    editedMonomerType === KetMonomerClass.Phosphate &&
    componentTypes.has(KetMonomerClass.Sugar)
  ) {
    necessaryAttachmentPoints.add(AttachmentPointName.R2);
  }
};

/**
Collects the attachment points a monomer must keep to stay eligible for
every RNA preset that references it. Returns undefined when the monomer is
not a preset component (sugar/base/phosphate) or takes part in no preset.
*/
const getPresetRequirements = (
  monomerType: KetMonomerClass,
  monomerTemplateRef: string,
  monomersLibraryParsedJson?: MonomersLibraryParsedJson | null,
):
  | {
      type: KetMonomerClass;
      attachmentPoints: AttachmentPointName[];
    }
  | undefined => {
  if (
    monomerType !== KetMonomerClass.Sugar &&
    monomerType !== KetMonomerClass.Base &&
    monomerType !== KetMonomerClass.Phosphate
  ) {
    return undefined;
  }

  const monomerTemplateId = monomerTemplateRef.replace(/^monomerTemplate-/, '');
  const isEditedMonomerTemplate = (templateId?: string) =>
    templateId === monomerTemplateRef || templateId === monomerTemplateId;
  const necessaryAttachmentPoints = new Set<AttachmentPointName>();

  monomersLibraryParsedJson?.root?.templates?.forEach(
    (templateRef: { $ref?: string }) => {
      const template = monomersLibraryParsedJson[templateRef.$ref ?? ''] as
        | RnaPresetTemplate
        | undefined;
      const isRnaPreset =
        template?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE &&
        template?.class === KetMonomerClass.RNA;
      const participatesInPreset = template?.templates?.some(
        (presetMonomerRef: { $ref?: string }) =>
          isEditedMonomerTemplate(presetMonomerRef.$ref),
      );

      if (!isRnaPreset || !participatesInPreset) {
        return;
      }

      if (!template.connections?.length) {
        const componentTypes = new Set(
          template.templates?.map((presetMonomerRef) =>
            isEditedMonomerTemplate(presetMonomerRef.$ref)
              ? monomerType
              : getTemplateClass(presetMonomerRef, monomersLibraryParsedJson),
          ),
        );

        addDefaultRnaPresetAttachmentPoints(
          componentTypes,
          monomerType,
          necessaryAttachmentPoints,
        );

        return;
      }

      template.connections.forEach((connection) => {
        [connection.endpoint1, connection.endpoint2].forEach((endpoint) => {
          const attachmentPointId = endpoint?.attachmentPointId;
          if (
            attachmentPointId &&
            isEditedMonomerTemplate(endpoint?.templateId)
          ) {
            necessaryAttachmentPoints.add(
              attachmentPointId as AttachmentPointName,
            );
          }
        });
      });
    },
  );

  if (necessaryAttachmentPoints.size === 0) {
    return undefined;
  }

  return {
    type: monomerType,
    attachmentPoints: sortAttachmentPoints([...necessaryAttachmentPoints]),
  };
};

export const getLibraryEditInitialValues = (
  libraryItem: MonomerItemType,
  monomersLibraryParsedJson?: MonomersLibraryParsedJson | null,
): MonomerCreationInitialValues => {
  const initialValues = getInitialValues(libraryItem, false);
  const presetRequirements = getPresetRequirements(
    initialValues.type,
    getMonomerTemplateReferenceFromMonomerItem(libraryItem),
    monomersLibraryParsedJson,
  );

  return {
    ...initialValues,
    libraryOnly: true,
    originalMonomerItem: libraryItem,
    modificationTypes: [...(libraryItem.props.modificationTypes ?? [])],
    ...(presetRequirements ? { presetRequirements } : {}),
  };
};

export const getEditAllInstancesInitialValues = (
  monomer: BaseMonomer,
  monomersLibraryParsedJson?: MonomersLibraryParsedJson | null,
): MonomerCreationInitialValues => {
  const initialValues = getInitialValues(monomer, true);
  const presetRequirements = getPresetRequirements(
    initialValues.type,
    getMonomerTemplateReferenceFromMonomerItem(monomer.monomerItem),
    monomersLibraryParsedJson,
  );

  return {
    ...initialValues,
    editMode: 'all',
    ...(presetRequirements ? { presetRequirements } : {}),
  };
};

/**
Returns true when the given `MonomerMicromolecule` sgroup represents the
same monomer type and symbol as `primaryMonomer`.

Use this to scope "edit all instances" to the sgroups the user selected.
*/
export const isSameMonomerType = (
  sgroup: MonomerMicromolecule,
  primaryMonomer: BaseMonomer,
): boolean => {
  const { props, label } = sgroup.monomer.monomerItem;
  const symbol = props.MonomerCode ?? label;
  const primarySymbol =
    primaryMonomer.monomerItem.props.MonomerCode ??
    primaryMonomer.monomerItem.label;
  return (
    props.MonomerClass === primaryMonomer.monomerItem.props.MonomerClass &&
    symbol === primarySymbol
  );
};

/**
 * Maps assigned attachment points to the corresponding monomer wizard states.
 * For RNA presets, it splits the points among the components based on structure.
 * For regular monomers, it assigns all points to the single wizard state.
 */
export const buildAssignedAttachmentPointsMap = (
  monomersToSave: WizardState[],
  assignedAttachmentPoints: Map<AttachmentPointName, [number, number]>,
  isRnaPresetType: boolean,
): AssignedAttachmentPointsByMonomerType => {
  const assignedAttachmentPointsByMonomer: AssignedAttachmentPointsByMonomerType =
    new Map();

  if (isRnaPresetType) {
    monomersToSave.forEach((componentWizardState) => {
      const assignedAttachmentPointsForComponent = new Map<
        AttachmentPointName,
        [number, number]
      >();

      assignedAttachmentPoints.forEach(
        ([attachmentAtomId, leavingGroupAtomId], attachmentPointName) => {
          if (
            componentWizardState.structure?.atoms?.includes(attachmentAtomId)
          ) {
            assignedAttachmentPointsForComponent.set(attachmentPointName, [
              attachmentAtomId,
              leavingGroupAtomId,
            ]);
          }
        },
      );

      assignedAttachmentPointsByMonomer.set(
        componentWizardState,
        assignedAttachmentPointsForComponent,
      );
    });
  } else if (monomersToSave.length > 0) {
    assignedAttachmentPointsByMonomer.set(
      monomersToSave[0],
      new Map(assignedAttachmentPoints),
    );
  }

  return assignedAttachmentPointsByMonomer;
};

const STANDARD_BOND_LENGTH = 1;

export const normalizeLeavingGroupAtomPositions = (
  struct: Struct,
  attachmentPoints: Map<AttachmentPointName, [number, number]>,
): Struct => {
  const atomIdMap = new Map<number, number>();
  const normalizedStruct = struct.clone(
    undefined,
    undefined,
    undefined,
    atomIdMap,
  );

  attachmentPoints.forEach(([attachmentAtomId, leavingAtomId]) => {
    const mappedAttachmentAtomId = atomIdMap.get(attachmentAtomId);
    const mappedLeavingAtomId = atomIdMap.get(leavingAtomId);

    if (
      mappedAttachmentAtomId === undefined ||
      mappedLeavingAtomId === undefined
    ) {
      return;
    }

    const attachmentAtom = normalizedStruct.atoms.get(mappedAttachmentAtomId);
    const leavingAtom = normalizedStruct.atoms.get(mappedLeavingAtomId);

    if (!attachmentAtom?.pp || !leavingAtom?.pp) {
      return;
    }

    const direction = Vec2.diff(leavingAtom.pp, attachmentAtom.pp);
    const distance = direction.length();

    if (distance <= STANDARD_BOND_LENGTH) {
      return;
    }

    leavingAtom.pp = attachmentAtom.pp.add(
      direction.scaled(STANDARD_BOND_LENGTH / distance),
    );
  });

  return normalizedStruct;
};
