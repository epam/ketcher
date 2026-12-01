/* eslint-disable react-hooks/set-state-in-effect */
import styles from './MonomerCreationWizard.module.less';
import selectStyles from '../../../component/form/Select/Select.module.less';
import { Dialog, Icon } from 'components';
import {
  type AtomLabel,
  type AttachmentPointClickData,
  type ComponentStructureUpdateData,
  type MonomerCreationInitialValues,
  type MonomerCreationState,
  type MonomerItemType,
  type RnaPresetComponentKey,
  type Struct,
  AttachmentPointName,
  CREATE_MONOMER_TOOL_NAME,
  getAttachmentPointLabel,
  getAttachmentPointNumberFromLabel,
  isValidRnaPresetCopyCode,
  isValidBilnAlias,
  isValidHelmAlias,
  KetcherLogger,
  ketcherProvider,
  KetMonomerClass,
  MonomerCreationAttachmentPointClickEvent,
  MonomerCreationComponentStructureUpdateEvent,
  NO_NATURAL_ANALOGUE,
  provideEditorInstance,
} from 'ketcher-core';
import Select from '../../../component/form/Select';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { isNaturalAnalogueRequired } from './components/NaturalAnaloguePicker/NaturalAnaloguePicker';
import {
  findBondBetweenRnaPresetComponents,
  getRnaPresetComponentKeysToSave,
  getRnaPresetStructureValidationResult,
} from './RnaPresetStructureValidation';
import { useDispatch, useSelector } from 'react-redux';
import { editorMonomerCreationStateSelector } from '../../../state/editor/selectors';
import { onAction } from '../../../state/shared';
import AttributeField from './components/AttributeField/AttributeField';
import Notification from './components/Notification/Notification';
import AttachmentPointEditPopup from '../AttachmentPointEditPopup/AttachmentPointEditPopup';
import type {
  AssignedAttachmentPointsByMonomerType,
  RnaPresetWizardAction,
  RnaPresetWizardComponentStateFieldId,
  RnaPresetWizardState,
  RnaPresetWizardStateFieldId,
  WizardAction,
  WizardFormFieldId,
  WizardNotification,
  WizardNotificationId,
  WizardNotifications,
  WizardState,
  WizardValues,
} from './MonomerCreationWizard.types';
import {
  MonomerCreationExternalNotificationAction,
  MonomerTypeSelectConfig,
  NotificationMessages,
  NotificationTypes,
} from './MonomerCreationWizard.constants';
import { validateMonomerLeavingGroups } from './MonomerLeavingGroupValidator';
import { useAppContext } from '../../../../../hooks';
import Editor from '../../../../editor';
import { isStructureContinuous } from '../../../../editor/utils/structureContinuity';
import { KETCHER_ROOT_NODE_CSS_SELECTOR } from '../../../../../constants';
import { createPortal } from 'react-dom';
import tools from '../../../action/tools';
import MonomerCreationWizardFields from './MonomerCreationWizardFields';
import { RnaPresetTabs } from './RnaPresetTabs';
import { inferPhosphatePosition } from './PhosphatePositionInference';
import {
  getLeavingAtomForAttachmentPoint,
  hasPhosphatePositionAttachmentPointConflict,
} from './RnaPresetAttachmentPointValidation';
import type {
  FinishNewMonomersCreationData,
  FinishNewMonomersCreationOptions,
  Selection,
} from '../../../../editor/Editor';
import { isNumber } from 'lodash';
import { showSnackbarNotification } from '../../../state/notifications';
import { buildAssignedAttachmentPointsMap } from './MonomerCreationWizard.utils';
import { useTranslation } from 'react-i18next';
import i18n from 'src/i18n/i18n';
import {
  autoAssignPropertiesForHiddenMonomer,
  getDefaultRnaComponentCode,
  getOtherLibraryMonomers,
  hasMonomerFieldCollision,
  isValidMonomerName,
} from './MonomerCreationWizardFields.utils';
import { saveLibraryMonomer } from './MonomerCreationWizard.library';
import { getInitialRnaPresetWizardState } from './MonomerCreationWizard.preset';
import { prepareRnaPresetSave } from './MonomerCreationWizard.presetSave';

const getInitialWizardState = (
  type = KetMonomerClass.CHEM,
  naturalAnalogue = '',
): WizardState => ({
  values: {
    type,
    symbol: '',
    name: '',
    naturalAnalogue,
    aliasHELM: '',
    aliasBILN: '',
  },
  errors: {},
  notifications: new Map(),
  structure: undefined,
});

const initialWizardState: WizardState = getInitialWizardState();

/** "R2", "R2 and R3", "R1, R2 and R3" — for preset requirement messages. */
const formatAttachmentPoints = (points: AttachmentPointName[]): string => {
  return points.length <= 1
    ? (points[0] ?? '')
    : `${points.slice(0, -1).join(', ')} and ${points[points.length - 1]}`;
};

/**
Builds initial wizard state seeded with values from an existing monomer
being edited. When `initialValues` is undefined returns the default empty
wizard state.
*/
type MonomerCreationWizardInitialState = {
  initialValues?: MonomerCreationInitialValues;
  hasDefaultAttachmentPoints?: boolean;
  isPreset?: boolean;
};

const getInitialWizardStateForEdit = ({
  initialValues,
  hasDefaultAttachmentPoints,
  isPreset,
}: MonomerCreationWizardInitialState): WizardState => {
  if (isPreset) {
    return {
      ...initialWizardState,
      values: { ...initialWizardState.values, type: 'rnaPreset' },
    };
  }
  if (!initialValues) {
    if (!hasDefaultAttachmentPoints) {
      return initialWizardState;
    }

    return {
      ...initialWizardState,
      notifications: new Map([
        [
          'defaultAttachmentPoints',
          {
            type: NotificationTypes.defaultAttachmentPoints,
            message: NotificationMessages.defaultAttachmentPoints,
          },
        ],
      ]),
    };
  }

  const state = {
    ...initialWizardState,
    values: {
      type: initialValues.type,
      symbol: initialValues.symbol,
      name: initialValues.name,
      naturalAnalogue: initialValues.naturalAnalogue,
      aliasHELM: initialValues.aliasHELM,
      aliasBILN: initialValues.aliasBILN,
    },
  };

  const notifications = new Map(state.notifications);

  /*
   * A library monomer that takes part in an RNA preset must keep its type and
   * the attachment points its presets require, otherwise it loses preset
   * eligibility. Reported as a dismissible warning when the wizard loads.
   */
  if (initialValues.libraryOnly && initialValues.presetRequirements) {
    notifications.set('editAllPresetWarning', {
      type: NotificationTypes.editAllPresetWarning,
      message: i18n.t(
        'components:monomerCreationWizard.notifications.editAllPresetWarning',
        {
          points: formatAttachmentPoints(
            initialValues.presetRequirements.attachmentPoints,
          ),
        },
      ),
    });
  }

  if (hasDefaultAttachmentPoints) {
    notifications.set('defaultAttachmentPoints', {
      type: NotificationTypes.defaultAttachmentPoints,
      message: NotificationMessages.defaultAttachmentPoints,
    });
  }

  return { ...state, notifications };
};

// BILN alias errors remain visible until the next submit attempt.
const fieldsValidatedOnSubmit = new Set<WizardFormFieldId>(['aliasBILN']);

const keepInfoNotifications = (notifications: WizardNotifications) =>
  new Map(
    [...notifications.entries()].filter(
      ([, notification]) => notification.type === 'info',
    ),
  );

const mergeValidationNotifications = (
  currentNotifications: WizardNotifications,
  validationNotifications: WizardNotifications,
) => new Map([...currentNotifications, ...validationNotifications]);

const initialRnaPresetWizardState: RnaPresetWizardState = {
  base: getInitialWizardState(KetMonomerClass.Base, NO_NATURAL_ANALOGUE),
  sugar: getInitialWizardState(KetMonomerClass.Sugar),
  phosphate: getInitialWizardState(KetMonomerClass.Phosphate),
  preset: {
    name: '',
    errors: {
      name: undefined,
      phosphatePosition: undefined,
    },
    notifications: new Map(),
    manuallyModifiedSymbols: {
      base: false,
      sugar: false,
      phosphate: false,
    },
  },
};

const presetTypeLabelKey: Partial<Record<KetMonomerClass, string>> = {
  [KetMonomerClass.Sugar]: 'common:monomerType.sugar',
  [KetMonomerClass.Base]: 'common:monomerType.base',
  [KetMonomerClass.Phosphate]: 'common:monomerType.phosphate',
};

const wizardReducer = (
  state: WizardState,
  action: WizardAction,
): WizardState => {
  switch (action.type) {
    case 'SetFieldValue': {
      const { fieldId, value } = action;

      const values = {
        ...state.values,
        [fieldId]: value,
      };

      if (fieldId === 'type') {
        values.naturalAnalogue = '';
      }

      return {
        ...state,
        values,
        errors: {
          ...state.errors,
          ...(fieldsValidatedOnSubmit.has(fieldId)
            ? {}
            : { [fieldId]: undefined }),
        },
      };
    }

    case 'SetErrors': {
      return {
        ...state,
        errors: {
          ...state.errors,
          ...action.errors,
        },
      };
    }

    case 'SetNotifications': {
      return {
        ...state,
        notifications: mergeValidationNotifications(
          state.notifications,
          action.notifications,
        ),
      };
    }

    case 'AddNotification': {
      const notifications = new Map(state.notifications);
      const { id } = action;
      if (!notifications.has(id)) {
        notifications.set(id, {
          type: NotificationTypes[id],
          message: NotificationMessages[id],
        });
      }

      return {
        ...state,
        notifications,
      };
    }

    case 'ResetErrors': {
      return {
        ...state,
        errors: {},
      };
    }

    case 'ResetValidationNotifications': {
      return {
        ...state,
        notifications: keepInfoNotifications(state.notifications),
      };
    }

    case 'ResetWizard': {
      return initialWizardState;
    }

    case 'RemoveNotification': {
      const notifications = new Map(state.notifications);
      notifications.delete(action.id);

      return {
        ...state,
        notifications,
      };
    }

    case 'SetStructure': {
      return {
        ...state,
        structure: action.structure,
      };
    }

    default: {
      return state;
    }
  }
};

const rnaPresetWizardReducer = (
  state: RnaPresetWizardState,
  action: RnaPresetWizardAction,
): RnaPresetWizardState => {
  if (action.type === 'ResetErrors') {
    return {
      ...state,
      preset: {
        ...state.preset,
        errors: {},
      },
    };
  }

  if (action.type === 'ResetValidationNotifications') {
    return {
      ...state,
      preset: {
        ...state.preset,
        notifications: keepInfoNotifications(state.preset.notifications),
      },
      sugar: {
        ...state.sugar,
        notifications: keepInfoNotifications(state.sugar.notifications),
      },
      base: {
        ...state.base,
        notifications: keepInfoNotifications(state.base.notifications),
      },
      phosphate: {
        ...state.phosphate,
        notifications: keepInfoNotifications(state.phosphate.notifications),
      },
    };
  }

  if (action.type === 'ResetWizard') {
    return initialRnaPresetWizardState;
  }

  if (action.type === 'RemoveNotification') {
    const presetNotifications = new Map(state.preset.notifications);
    const baseNotifications = new Map(state.base.notifications);
    const sugarNotifications = new Map(state.sugar.notifications);
    const phosphateNotifications = new Map(state.phosphate.notifications);

    presetNotifications.delete(action.id);
    baseNotifications.delete(action.id);
    sugarNotifications.delete(action.id);
    phosphateNotifications.delete(action.id);

    return {
      ...state,
      preset: {
        ...state.preset,
        notifications: presetNotifications,
      },
      sugar: {
        ...state.sugar,
        notifications: sugarNotifications,
      },
      base: {
        ...state.base,
        notifications: baseNotifications,
      },
      phosphate: {
        ...state.phosphate,
        notifications: phosphateNotifications,
      },
    };
  }

  if (action.type === 'SetModificationTypes') {
    return {
      ...state,
      [action.rnaComponentKey]: {
        ...state[action.rnaComponentKey],
        modificationTypes: action.modificationTypes,
      },
    };
  }

  if (!action.rnaComponentKey) {
    return state;
  }

  // Handle UpdateRnaPresetComponentStructure action
  if (action.type === 'UpdateRnaPresetComponentStructure') {
    return {
      ...state,
      [action.rnaComponentKey]: {
        ...state[action.rnaComponentKey],
        structure: {
          atoms: action.atomIds,
          bonds: action.bondIds,
        },
      },
    };
  }

  const { rnaComponentKey, ...restAction } = action;

  if (action.type === 'SetNotifications') {
    return {
      ...state,
      [action.rnaComponentKey]: {
        ...state[action.rnaComponentKey],
        notifications: mergeValidationNotifications(
          state[action.rnaComponentKey].notifications,
          action.notifications,
        ),
      },
    };
  }

  if (restAction.type === 'SetRnaPresetComponentStructure') {
    return {
      ...state,
      [rnaComponentKey]: {
        ...state[rnaComponentKey],
        structure: restAction.editor?.explicitSelected(),
      },
    };
  }

  if (rnaComponentKey !== 'preset') {
    const updatedState = {
      ...state,
      [rnaComponentKey]: wizardReducer(state[rnaComponentKey], restAction),
    };

    if (
      restAction.type === 'SetFieldValue' &&
      restAction.fieldId === 'naturalAnalogue'
    ) {
      updatedState[rnaComponentKey].modificationTypes = [];
    }

    // Track manual symbol modifications
    if (
      restAction.type === 'SetFieldValue' &&
      restAction.fieldId === 'symbol'
    ) {
      return {
        ...updatedState,
        preset: {
          ...updatedState.preset,
          manuallyModifiedSymbols: {
            ...updatedState.preset.manuallyModifiedSymbols,
            [rnaComponentKey]: true,
          },
        },
      };
    }

    return updatedState;
  }

  if (restAction.type === 'SetErrors') {
    return {
      ...state,
      preset: {
        ...state.preset,
        errors: {
          ...state.preset.errors,
          ...restAction.errors,
        },
      },
    };
  }

  if (restAction.type === 'SetFieldValue') {
    let updatedState = {
      ...state,
      preset: {
        ...state.preset,
        [restAction.fieldId]: restAction.value,
        errors: {
          ...state.preset.errors,
          [restAction.fieldId]: undefined,
        },
      },
    };

    // When preset code changes, update monomer symbols that haven't been manually modified
    if (restAction.fieldId === 'name') {
      const newPresetCode = restAction.value;
      const { manuallyModifiedSymbols } = state.preset;

      if (!manuallyModifiedSymbols.base) {
        updatedState = {
          ...updatedState,
          base: {
            ...updatedState.base,
            values: {
              ...updatedState.base.values,
              symbol: newPresetCode
                ? getDefaultRnaComponentCode(
                    newPresetCode,
                    KetMonomerClass.Base,
                  )
                : '',
            },
          },
        };
      }

      if (!manuallyModifiedSymbols.sugar) {
        updatedState = {
          ...updatedState,
          sugar: {
            ...updatedState.sugar,
            values: {
              ...updatedState.sugar.values,
              symbol: newPresetCode
                ? getDefaultRnaComponentCode(
                    newPresetCode,
                    KetMonomerClass.Sugar,
                  )
                : '',
            },
          },
        };
      }

      if (!manuallyModifiedSymbols.phosphate) {
        updatedState = {
          ...updatedState,
          phosphate: {
            ...updatedState.phosphate,
            values: {
              ...updatedState.phosphate.values,
              symbol: newPresetCode
                ? getDefaultRnaComponentCode(
                    newPresetCode,
                    KetMonomerClass.Phosphate,
                  )
                : '',
            },
          },
        };
      }
    }

    return updatedState;
  }

  return {
    ...state,
  };
};

/**
Checks if all mandatory properties required for a non-hidden monomer are filled.
Note: 'name' is not mandatory and will be auto-generated from symbol if empty.
@param values - The wizard form values to check
@returns true if Code (symbol) is filled and Natural analogue is filled (when required)
*/
const hasAllMandatoryPropertiesFilled = (values: WizardValues): boolean => {
  const { type, symbol, naturalAnalogue } = values;

  // Check if Code/symbol is filled
  if (!symbol?.trim()) {
    return false;
  }

  // Check if Natural analogue is filled (only required for certain types)
  if (isNaturalAnalogueRequired(type) && !naturalAnalogue?.trim()) {
    return false;
  }

  return true;
};

const validateInputs = (
  libraryMonomers: MonomerItemType[],
  values: WizardValues,
  shouldSkipUniquenessChecks = false,
  shouldSkipMandatoryCheck = false,
  originalMonomerItem?: MonomerItemType,
  initialName?: string,
) => {
  const library = getOtherLibraryMonomers(libraryMonomers, originalMonomerItem);
  const errors: Partial<Record<WizardFormFieldId, boolean>> = {};
  const notifications = new Map<WizardNotificationId, WizardNotification>();
  const optionalFields = new Set(['aliasHELM', 'aliasBILN', 'name']);

  Object.entries(values).forEach(([key, value]) => {
    if (!value?.trim()) {
      if (
        !shouldSkipMandatoryCheck &&
        !optionalFields.has(key) &&
        (key !== 'naturalAnalogue' || isNaturalAnalogueRequired(values.type))
      ) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('emptyMandatoryFields', {
          type: 'error',
          message: NotificationMessages.emptyMandatoryFields,
        });
      }
      return;
    }

    if (key === 'symbol') {
      const symbolRegex = /^[a-zA-Z0-9-_*]*$/;
      if (!symbolRegex.test(value)) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('invalidSymbol', {
          type: 'error',
          message: NotificationMessages.invalidSymbol,
        });

        return;
      }

      if (
        !shouldSkipUniquenessChecks &&
        hasMonomerFieldCollision(
          library,
          'symbol',
          value,
          values.type,
          originalMonomerItem,
        )
      ) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('symbolExists', {
          type: 'error',
          message: NotificationMessages.symbolExists,
        });
      }
    }

    if (key === 'name') {
      if (!isValidMonomerName(value, initialName)) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('invalidName', {
          type: 'error',
          message: NotificationMessages.invalidName,
        });

        return;
      }
    }

    if (key === 'aliasHELM') {
      if (value && !isValidHelmAlias(value)) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('invalidHELMAlias', {
          type: 'error',
          message: NotificationMessages.invalidHELMAlias,
        });

        return;
      }

      if (
        !shouldSkipUniquenessChecks &&
        hasMonomerFieldCollision(
          library,
          'aliasHELM',
          value,
          values.type,
          originalMonomerItem,
        )
      ) {
        errors[key as WizardFormFieldId] = true;
        notifications.set('notUniqueHELMAlias', {
          type: 'error',
          message: NotificationMessages.notUniqueHELMAlias,
        });
      }
    }

    if (key !== 'aliasBILN') {
      return;
    }

    if (value && !isValidBilnAlias(value)) {
      errors[key as WizardFormFieldId] = true;
      notifications.set('invalidBILNAlias', {
        type: 'error',
        message: NotificationMessages.invalidBILNAlias,
      });

      return;
    }

    if (
      shouldSkipUniquenessChecks ||
      !hasMonomerFieldCollision(
        library,
        'aliasBILN',
        value,
        values.type,
        originalMonomerItem,
      )
    ) {
      return;
    }

    errors[key as WizardFormFieldId] = true;
    notifications.set('notUniqueBILNAlias', {
      type: 'error',
      message: NotificationMessages.notUniqueBILNAlias,
    });
  });

  return { errors, notifications };
};

const validateAttachmentPoints = (attachmentPoints: AttachmentPointName[]) => {
  const notifications = new Map<WizardNotificationId, WizardNotification>();
  const problematicAttachmentPoints = new Set<AttachmentPointName>();

  if (attachmentPoints.length === 0) {
    notifications.set('noAttachmentPoints', {
      type: 'error',
      message: NotificationMessages.noAttachmentPoints,
    });

    return { notifications, problematicAttachmentPoints };
  }

  const sideAttachmentPoints = attachmentPoints.filter(
    (attachmentPointName) => {
      const pointNumber =
        getAttachmentPointNumberFromLabel(attachmentPointName);
      return pointNumber > 2;
    },
  );

  if (sideAttachmentPoints.length === 0) {
    return { notifications, problematicAttachmentPoints };
  }

  const expectedSequence: number[] = [];
  for (let i = 3; i < 3 + sideAttachmentPoints.length; i++) {
    expectedSequence.push(i);
  }

  const actualNumbers = sideAttachmentPoints
    .map(getAttachmentPointNumberFromLabel)
    .sort((a, b) => a - b);

  actualNumbers.forEach((actualNumber) => {
    if (expectedSequence.includes(actualNumber)) {
      return;
    }

    const problematicPointName = getAttachmentPointLabel(actualNumber);
    problematicAttachmentPoints.add(problematicPointName);
  });

  if (problematicAttachmentPoints.size > 0) {
    notifications.set('incorrectAttachmentPointsOrder', {
      type: 'error',
      message: NotificationMessages.incorrectAttachmentPointsOrder,
    });
  }

  return { notifications, problematicAttachmentPoints };
};

const validateStructure = (structure: Struct, editor: Editor) => {
  const notifications = new Map<WizardNotificationId, WizardNotification>();
  const isStructureImpure = Editor.isStructureImpure(structure);
  if (isStructureImpure) {
    notifications.set('impureStructure', {
      type: 'error',
      message: NotificationMessages.impureStructure,
    });
  }

  const isMinimalViableStructure = Editor.isMinimalViableStructure(
    structure,
    editor.monomerCreationState,
  );
  if (!isMinimalViableStructure) {
    notifications.set('notMinimalViableStructure', {
      type: 'error',
      message: NotificationMessages.notMinimalViableStructure,
    });
    return notifications;
  }

  const structureIsContinuous = isStructureContinuous(structure);
  if (!structureIsContinuous) {
    notifications.set('incontinuousStructure', {
      type: 'error',
      message: NotificationMessages.incontinuousStructure,
    });
  }

  return notifications;
};

const validateModificationTypes = (
  modificationTypes: string[],
  naturalAnalogue: string,
  originalMonomerItem?: MonomerItemType,
) => {
  const editor = provideEditorInstance();
  const notifications = new Map<WizardNotificationId, WizardNotification>();
  const errors: Record<string, boolean> = {};
  const existingModificationTypes = getOtherLibraryMonomers(
    editor?.monomersLibrary,
    originalMonomerItem,
  )
    .filter(
      ({ props }) =>
        props.MonomerClass === KetMonomerClass.AminoAcid &&
        props.MonomerNaturalAnalogCode === naturalAnalogue,
    )
    .flatMap(({ props }) => props.modificationTypes ?? []);
  const hasEmptyType = modificationTypes.some(
    (modificationType) => !modificationType.trim(),
  );

  // Check for empty modification types
  if (hasEmptyType) {
    errors.emptyModificationType = true;
    notifications.set('emptyMandatoryFields', {
      type: 'error',
      message: NotificationMessages.emptyMandatoryFields,
    });
  }

  // Check for duplicate modification types
  modificationTypes.forEach((modificationType) => {
    const occurrences = modificationTypes.filter(
      (type) => type === modificationType,
    ).length;

    if (occurrences <= 1) {
      return;
    }

    errors[modificationType] = true;
    notifications.set('symbolExists', {
      type: 'error',
      message: NotificationMessages.notUniqueModificationTypes,
    });
  });

  // Check if same modification types exist for same natural analogues
  existingModificationTypes.forEach(
    (modificationTypeInsideSameNaturalAnalogue) => {
      if (
        !modificationTypes.includes(modificationTypeInsideSameNaturalAnalogue)
      ) {
        return;
      }

      errors[modificationTypeInsideSameNaturalAnalogue] = true;
      notifications.set('modificationTypeExists', {
        type: 'error',
        message: NotificationMessages.modificationTypeExists,
      });
    },
  );

  return { notifications, errors };
};

type MonomerCreationWizardInternalProps = {
  monomerCreationState: NonNullable<MonomerCreationState>;
};

const MonomerCreationWizardInternal = ({
  monomerCreationState,
}: MonomerCreationWizardInternalProps) => {
  const { t } = useTranslation(['components', 'common']);
  const { ketcherId } = useAppContext();
  const ketcher = ketcherProvider.getKetcher(ketcherId);
  const editor = ketcher.editor as Editor;
  const dispatch = useDispatch();

  const leftColumnRef = useRef<HTMLDivElement>(null);

  // Fit the structure into the area left free by the wizard's panels once,
  // when the wizard opens. Exiting the wizard does not adjust zoom/position.
  useLayoutEffect(() => {
    if (leftColumnRef.current) {
      editor.fitStructToMonomerCreationViewport(leftColumnRef.current);
    }
  }, [editor]);

  // Initial wizard values are derived once on mount. The wizard is mounted
  // only while `monomerCreationState` is set (see the wrapper below), so
  // edit-mode initial values from `editInstanceInitialValues` are seeded via
  // the lazy initializer instead of a useEffect that would race with user
  // input.
  const [wizardState, wizardStateDispatch] = useReducer(
    wizardReducer,
    {
      initialValues: monomerCreationState.editInstanceInitialValues,
      hasDefaultAttachmentPoints:
        monomerCreationState.hasDefaultAttachmentPoints,
      isPreset: Boolean(monomerCreationState.presetInitialValues),
    },
    getInitialWizardStateForEdit,
  );
  const [rnaPresetWizardState, rnaPresetWizardStateDispatch] = useReducer(
    rnaPresetWizardReducer,
    monomerCreationState,
    (state) =>
      getInitialRnaPresetWizardState(state, initialRnaPresetWizardState),
  );

  const [attachmentPointEditPopupData, setAttachmentPointEditPopupData] =
    useState<AttachmentPointClickData | null>(null);

  const {
    values,
    notifications: monomerWizardNotifications,
    errors,
  } = wizardState;
  const { type, symbol, name, naturalAnalogue, aliasHELM, aliasBILN } = values;
  const originalMonomerItem =
    monomerCreationState.editInstanceInitialValues?.originalMonomerItem;
  const libraryOnly =
    monomerCreationState.editInstanceInitialValues?.libraryOnly;
  const presetRequirements =
    monomerCreationState.editInstanceInitialValues?.presetRequirements;
  const [modificationTypes, setModificationTypes] = useState<string[]>(
    () =>
      monomerCreationState.editInstanceInitialValues?.modificationTypes ?? [],
  );
  const [leavingGroupDialogMessage, setLeavingGroupDialogMessage] =
    useState('');
  const [pendingType, setPendingType] = useState<
    KetMonomerClass | string | null
  >(null);
  const [showTypeChangeDialog, setShowTypeChangeDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [phosphatePosition, setPhosphatePosition] = useState<
    '3' | '5' | undefined
  >(() => {
    const position =
      monomerCreationState.presetInitialValues?.initialValues.phosphatePosition;
    return position === 'left' ? '5' : position === 'right' ? '3' : undefined;
  });
  /**
  Stores user-overridden leaving atom labels for connection (readonly)
  attachment points, keyed by "<componentKey>:<apName>" to handle cases
  where two components share the same AP name (e.g. base R1 / phosphate R1).
  */
  const [connectionLeavingAtoms, setConnectionLeavingAtoms] = useState<
    Map<string, AtomLabel>
  >(() => new Map(monomerCreationState.rnaConnectionLeavingAtoms));
  const presetSaveInputs = JSON.stringify({
    preset: {
      name: rnaPresetWizardState.preset.name,
      properties: rnaPresetWizardState.preset.properties,
    },
    components: (['sugar', 'base', 'phosphate'] as const).map((role) => ({
      values: rnaPresetWizardState[role].values,
      modificationTypes: rnaPresetWizardState[role].modificationTypes,
      structure: rnaPresetWizardState[role].structure,
    })),
    phosphatePosition,
    connectionLeavingAtoms: [...connectionLeavingAtoms],
  });
  const presetSaveInputsRef = useRef(presetSaveInputs);
  useLayoutEffect(() => {
    presetSaveInputsRef.current = presetSaveInputs;
  }, [presetSaveInputs]);
  const [
    hasActiveRnaPresetAtomValidationErrors,
    setHasActiveRnaPresetAtomValidationErrors,
  ] = useState(false);

  const handleConnectionLeavingAtomChange = useCallback(
    (
      apName: AttachmentPointName,
      newLeavingAtomLabel: AtomLabel,
      componentKey: RnaPresetComponentKey,
    ) => {
      setConnectionLeavingAtoms((prev) => {
        const next = new Map(prev);
        next.set(`${componentKey}:${apName}`, newLeavingAtomLabel);
        return next;
      });
    },
    [],
  );
  const isRnaPresetType = type === 'rnaPreset';
  const rnaPresetComponentStructures = useMemo(
    () => ({
      base: {
        structure: rnaPresetWizardState.base.structure,
      },
      sugar: {
        structure: rnaPresetWizardState.sugar.structure,
      },
      phosphate: {
        structure: rnaPresetWizardState.phosphate.structure,
      },
    }),
    [
      rnaPresetWizardState.base.structure,
      rnaPresetWizardState.phosphate.structure,
      rnaPresetWizardState.sugar.structure,
    ],
  );
  const notifications = isRnaPresetType
    ? new Map([
        ...(rnaPresetWizardState.preset.notifications || []),
        ...(rnaPresetWizardState.sugar.notifications || []),
        ...(rnaPresetWizardState.base.notifications || []),
        ...(rnaPresetWizardState.phosphate.notifications || []),
      ])
    : monomerWizardNotifications;
  const handleNotificationDismiss = useCallback(
    (id: WizardNotificationId) => {
      if (isRnaPresetType) {
        rnaPresetWizardStateDispatch({ type: 'RemoveNotification', id });
        return;
      }

      wizardStateDispatch({ type: 'RemoveNotification', id });
    },
    [isRnaPresetType, rnaPresetWizardStateDispatch, wizardStateDispatch],
  );

  useEffect(() => {
    const externalNotificationEventListener = (event: Event) => {
      const notificationId = (event as CustomEvent<WizardNotificationId>)
        .detail;
      if (notificationId) {
        wizardStateDispatch({ type: 'AddNotification', id: notificationId });
      }
    };

    globalThis.addEventListener(
      MonomerCreationExternalNotificationAction,
      externalNotificationEventListener,
    );

    return () => {
      globalThis.removeEventListener(
        MonomerCreationExternalNotificationAction,
        externalNotificationEventListener,
      );
    };
  }, []);

  useEffect(() => {
    const attachmentPointClickHandler = (event: Event) => {
      const clickData = (event as CustomEvent<AttachmentPointClickData>).detail;
      const { attachmentPointName, position } = clickData;

      setAttachmentPointEditPopupData({
        attachmentPointName,
        position,
      });
    };

    globalThis.addEventListener(
      MonomerCreationAttachmentPointClickEvent,
      attachmentPointClickHandler,
    );

    return () => {
      globalThis.removeEventListener(
        MonomerCreationAttachmentPointClickEvent,
        attachmentPointClickHandler,
      );
    };
  }, []);

  // Listen for component structure updates from the Editor
  // This handles auto-assignment of new atoms to components
  useEffect(() => {
    const isValidRnaComponentKey = (
      key: string,
    ): key is RnaPresetWizardComponentStateFieldId => {
      return key === 'base' || key === 'sugar' || key === 'phosphate';
    };

    const componentStructureUpdateHandler = (event: Event) => {
      const updateData = (event as CustomEvent<ComponentStructureUpdateData>)
        .detail;
      const { componentKey, atomIds, bondIds } = updateData;

      // Only handle updates for valid RNA component keys (not 'preset')
      if (!isValidRnaComponentKey(componentKey)) {
        return;
      }

      rnaPresetWizardStateDispatch({
        type: 'UpdateRnaPresetComponentStructure',
        rnaComponentKey: componentKey,
        atomIds,
        bondIds,
      });
    };

    globalThis.addEventListener(
      MonomerCreationComponentStructureUpdateEvent,
      componentStructureUpdateHandler,
    );

    return () => {
      globalThis.removeEventListener(
        MonomerCreationComponentStructureUpdateEvent,
        componentStructureUpdateHandler,
      );
    };
  }, []);

  const applyTypeChange = (newType: KetMonomerClass | string) => {
    setModificationTypes([]);
    setPhosphatePosition(undefined);
    editor?.setMonomerCreationSelectedType?.(newType as KetMonomerClass);
    if (type !== newType && (type === 'rnaPreset' || newType === 'rnaPreset')) {
      wizardStateDispatch({
        type: 'ResetWizard',
      });
      rnaPresetWizardStateDispatch({
        type: 'ResetWizard',
      });
    } else {
      wizardStateDispatch({
        type: 'SetFieldValue',
        fieldId: 'aliasHELM',
        value: '',
      });
      wizardStateDispatch({
        type: 'SetFieldValue',
        fieldId: 'aliasBILN',
        value: '',
      });
    }

    wizardStateDispatch({
      type: 'SetFieldValue',
      fieldId: 'type',
      value: newType as KetMonomerClass,
    });

    editor.setRnaMonomerCreationMode(newType === 'rnaPreset');
  };

  const handleFieldChange = (
    fieldId: WizardFormFieldId,
    value: KetMonomerClass | string,
  ) => {
    if (fieldId === 'type') {
      if (type === 'rnaPreset' && value !== 'rnaPreset') {
        setPendingType(value as KetMonomerClass);
        setShowTypeChangeDialog(true);
        return;
      }
      applyTypeChange(value);
    } else {
      if (fieldId === 'naturalAnalogue') {
        setModificationTypes([]);
      }
      wizardStateDispatch({
        type: 'SetFieldValue',
        fieldId,
        value,
      });
    }
  };

  const monomerTypeSelectOptions = useMemo(
    () =>
      MonomerTypeSelectConfig.filter(
        (option) => !libraryOnly || option.value !== 'rnaPreset',
      ).map((option) => ({
        ...option,
        children: (
          <div className={styles.typeOption}>
            <Icon name={option.iconName} />
            {option.label}
          </div>
        ),
      })),
    [libraryOnly],
  );

  const resetWizard = () => {
    wizardStateDispatch({ type: 'ResetWizard' });
    rnaPresetWizardStateDispatch({ type: 'ResetWizard' });
    setPhosphatePosition(undefined);
    setAttachmentPointEditPopupData(null);
  };

  const handlePhosphatePositionChange = useCallback(
    (value: '3' | '5' | undefined) => {
      setPhosphatePosition(value);
      rnaPresetWizardStateDispatch({
        type: 'SetErrors',
        errors: {
          phosphatePosition: undefined,
        },
        rnaComponentKey: 'preset',
      });
      rnaPresetWizardStateDispatch({
        type: 'RemoveNotification',
        id: 'phosphatePositionNotSelected',
      });
      rnaPresetWizardStateDispatch({
        type: 'RemoveNotification',
        id: 'invalidPhosphatePositionAttachmentPoints',
      });
    },
    [],
  );

  const selectRectangleAction = tools['select-rectangle'].action;

  const handleAttachmentPointNameChange = (
    currentName: AttachmentPointName,
    newName: AttachmentPointName,
  ) => {
    editor.reassignAttachmentPoint(currentName, newName);
  };

  const handleLeavingAtomChange = (
    apName: AttachmentPointName,
    newLeavingAtomLabel: AtomLabel,
  ) => {
    editor.changeLeavingAtomLabel(apName, newLeavingAtomLabel);
  };

  const handleAttachmentPointEditPopupClose = () => {
    setAttachmentPointEditPopupData(null);
    editor.cleanupCloseAttachmentPointEditPopup();
  };

  const handleDiscard = () => {
    editor.closeMonomerCreationWizard(true);

    dispatch(onAction(selectRectangleAction));
    resetWizard();
  };

  // Recompute atom ownership highlights only after component structures change
  // while ownership validation errors are active. `problematicAtomIds` is
  // derived purely from other state/props, so it is computed inline (memoized)
  // instead of being synchronized one render late via an effect.
  //
  // `hasActiveRnaPresetAtomValidationErrors` is intentionally NOT cleared here
  // when the recomputed set becomes empty: doing so during render caused
  // React to re-render before committing, so `problematicAtomIds` (guarded by
  // the now-false flag) became `null` and the sync effect below skipped
  // pushing the empty set to the editor, leaving stale highlights on screen.
  // The flag now stays active until the next submit/discard (see
  // `handleSubmit`/`handleDiscard`), so every recompute — including one that
  // resolves to an empty set — is always synced to the editor.
  const problematicAtomIds = useMemo(() => {
    return !isRnaPresetType ||
      !hasActiveRnaPresetAtomValidationErrors ||
      !editor?.render?.monomerCreationState
      ? null
      : getRnaPresetStructureValidationResult(
          editor.struct(),
          rnaPresetComponentStructures,
        ).problematicAtomIds;
  }, [
    editor,
    isRnaPresetType,
    hasActiveRnaPresetAtomValidationErrors,
    rnaPresetComponentStructures,
  ]);

  // Syncing the derived problematic-atom set to the (non-React) editor render
  // state is a legitimate effect: it just informs an external system.
  useEffect(() => {
    if (problematicAtomIds) {
      editor.setProblematicAtoms(problematicAtomIds);
    }
  }, [editor, problematicAtomIds]);

  // Capture the attachment-point-in-use data once at mount so the effect below
  // can read it without adding it as a reactive dep (the notification is only
  // relevant when the wizard opens, not on subsequent state changes).
  const attachmentAtomIdsAtOpenRef = useRef(
    monomerCreationState?.attachmentAtomIdsWithExternalBonds,
  );

  // Show a dismissible info notification when the wizard is opened for an
  // existing monomer whose attachment points are currently in use by canvas bonds.
  useEffect(() => {
    const attachmentAtomIdsWithExternalBonds =
      attachmentAtomIdsAtOpenRef.current;
    if (
      !attachmentAtomIdsWithExternalBonds ||
      attachmentAtomIdsWithExternalBonds.size === 0
    ) {
      return;
    }

    const attachmentPointsList = [
      ...attachmentAtomIdsWithExternalBonds.keys(),
    ].join(' and ');
    const message = t(
      'components:monomerCreationWizard.notifications.usedAttachmentPointsWarning',
      { points: attachmentPointsList },
    );

    wizardStateDispatch({
      type: 'SetNotifications',
      notifications: new Map([
        [
          'usedAttachmentPointsWarning',
          {
            type: 'warning',
            message,
          },
        ],
      ]),
    });
  }, [t]);

  const { assignedAttachmentPoints } = monomerCreationState;

  const autoPhosphatePosition = useMemo(() => {
    if (!isRnaPresetType || monomerCreationState.presetInitialValues) {
      return;
    }

    const sugarAttachmentPoints = new Map<
      AttachmentPointName,
      [number, number]
    >();
    const phosphateAttachmentPoints = new Map<
      AttachmentPointName,
      [number, number]
    >();

    assignedAttachmentPoints.forEach(
      ([attachmentAtomId, leavingGroupAtomId], attachmentPointName) => {
        if (
          rnaPresetWizardState.sugar.structure?.atoms?.includes(
            attachmentAtomId,
          )
        ) {
          sugarAttachmentPoints.set(attachmentPointName, [
            attachmentAtomId,
            leavingGroupAtomId,
          ]);
        }

        if (
          rnaPresetWizardState.phosphate.structure?.atoms?.includes(
            attachmentAtomId,
          )
        ) {
          phosphateAttachmentPoints.set(attachmentPointName, [
            attachmentAtomId,
            leavingGroupAtomId,
          ]);
        }
      },
    );

    return inferPhosphatePosition(
      sugarAttachmentPoints,
      phosphateAttachmentPoints,
    );
  }, [
    isRnaPresetType,
    monomerCreationState.presetInitialValues,
    assignedAttachmentPoints,
    rnaPresetWizardState.phosphate.structure,
    rnaPresetWizardState.sugar.structure,
  ]);

  useEffect(() => {
    if (autoPhosphatePosition) {
      handlePhosphatePositionChange(autoPhosphatePosition);
    }
  }, [autoPhosphatePosition, handlePhosphatePositionChange]);

  const validateMonomerWizard = (
    assignedAttachmentPointsByMonomer: AssignedAttachmentPointsByMonomerType,
    currentWizardState: WizardState = wizardState,
  ) => {
    let canSaveMonomers = true;

    if (!currentWizardState.structure) {
      KetcherLogger.error('Monomer structure is undefined');

      return;
    }

    const monomerAssignedAttachmentPoints =
      assignedAttachmentPointsByMonomer.get(currentWizardState);

    if (!monomerAssignedAttachmentPoints) {
      KetcherLogger.error('Monomer attachment points map is undefined');

      return;
    }

    /*
     * A library monomer that participates in a preset must keep its type and
     * the attachment points its presets require. Losing eligibility is
     * reported as a single error that takes precedence over all other
     * validation results.
     */
    if (libraryOnly && presetRequirements) {
      const missingRequiredAttachmentPoints =
        presetRequirements.attachmentPoints.filter(
          (attachmentPoint) =>
            !monomerAssignedAttachmentPoints.has(attachmentPoint),
        );

      if (
        type !== presetRequirements.type ||
        missingRequiredAttachmentPoints.length > 0
      ) {
        wizardStateDispatch({
          type: 'SetNotifications',
          notifications: new Map([
            [
              'editAllPresetError',
              {
                type: 'error',
                message: t(
                  'components:monomerCreationWizard.notifications.editAllPresetError',
                  {
                    type: t(
                      presetTypeLabelKey[presetRequirements.type] ??
                        'common:monomerType.sugar',
                    ),
                    points: formatAttachmentPoints(
                      presetRequirements.attachmentPoints,
                    ),
                  },
                ),
              },
            ],
          ]),
        });

        return false;
      }
    }

    const structure = editor.structSelected(currentWizardState.structure);
    const { values: valuesToSave } = currentWizardState;
    const { errors: inputsErrors, notifications: inputsNotifications } =
      validateInputs(
        provideEditorInstance().monomersLibrary,
        valuesToSave,
        false,
        false,
        originalMonomerItem,
        monomerCreationState.editInstanceInitialValues?.name,
      );
    if (Object.keys(inputsErrors).length > 0) {
      wizardStateDispatch({ type: 'SetErrors', errors: inputsErrors });
      wizardStateDispatch({
        type: 'SetNotifications',
        notifications: inputsNotifications,
      });
      return;
    }

    const {
      notifications: attachmentPointsNotifications,
      problematicAttachmentPoints,
    } = validateAttachmentPoints([...monomerAssignedAttachmentPoints.keys()]);
    if (attachmentPointsNotifications.size > 0) {
      wizardStateDispatch({
        type: 'SetNotifications',
        notifications: attachmentPointsNotifications,
      });
      editor.setProblematicAttachmentPoints(problematicAttachmentPoints);
      return;
    }

    const {
      errors: modificationTypesErrors,
      notifications: modificationTypesNotifications,
    } = validateModificationTypes(
      modificationTypes,
      naturalAnalogue,
      originalMonomerItem,
    );
    if (Object.keys(modificationTypesErrors).length > 0) {
      wizardStateDispatch({
        type: 'SetErrors',
        errors: modificationTypesErrors,
      });
      wizardStateDispatch({
        type: 'SetNotifications',
        notifications: modificationTypesNotifications,
      });
      return;
    }

    const structureNotifications = validateStructure(structure, editor);
    if (structureNotifications.size > 0) {
      wizardStateDispatch({
        type: 'SetNotifications',
        notifications: structureNotifications,
      });
      return;
    }

    if (type) {
      const leavingGroupNotifications = validateMonomerLeavingGroups(
        editor,
        type,
        monomerAssignedAttachmentPoints,
      );
      if (leavingGroupNotifications.size > 0) {
        canSaveMonomers = false;
        const firstMessage = [...leavingGroupNotifications.values()][0].message;
        setLeavingGroupDialogMessage(firstMessage);
      }
    }

    return canSaveMonomers;
  };

  const validateRnaPresetWizard = (
    assignedAttachmentPointsByMonomer: AssignedAttachmentPointsByMonomerType,
  ) => {
    const coreEditor = provideEditorInstance(ketcherId);
    if (!coreEditor) {
      dispatch(
        showSnackbarNotification(
          'The RNA preset editor is no longer available.',
        ),
      );
      return false;
    }
    let canSaveMonomers = true;
    const componentsToValidate: Array<{
      name: Exclude<RnaPresetWizardStateFieldId, 'preset'>;
      wizardState: WizardState;
    }> = [
      {
        name: 'base',
        wizardState: rnaPresetWizardState.base,
      },
      {
        name: 'phosphate',
        wizardState: rnaPresetWizardState.phosphate,
      },
      {
        name: 'sugar',
        wizardState: rnaPresetWizardState.sugar,
      },
    ];

    // check structure
    const presetNotifications = new Map<
      WizardNotificationId,
      WizardNotification
    >();
    const wizardStruct = editor.struct();
    const { issues: structureIssues, problematicAtomIds } =
      getRnaPresetStructureValidationResult(
        wizardStruct,
        rnaPresetComponentStructures,
      );

    if (structureIssues.length > 0) {
      canSaveMonomers = false;
      structureIssues.forEach((issueId) => {
        presetNotifications.set(issueId, {
          type: NotificationTypes[issueId],
          message: NotificationMessages[issueId],
        });
      });

      if (structureIssues.includes('rnaPresetMissingComponents')) {
        rnaPresetWizardStateDispatch({
          type: 'SetErrors',
          errors: {
            components: true,
          },
          rnaComponentKey: 'preset',
        });
      }
    }

    if (problematicAtomIds.size > 0) {
      setHasActiveRnaPresetAtomValidationErrors(true);
      editor.setProblematicAtoms(problematicAtomIds);
    }

    const sugarAttachmentPoints = assignedAttachmentPointsByMonomer.get(
      rnaPresetWizardState.sugar,
    );
    const phosphateAttachmentPoints = assignedAttachmentPointsByMonomer.get(
      rnaPresetWizardState.phosphate,
    );

    const bondBetweenSugarAndBase = findBondBetweenRnaPresetComponents(
      wizardStruct,
      rnaPresetWizardState.sugar.structure?.atoms || [],
      rnaPresetWizardState.base.structure?.atoms || [],
    );
    const bondBetweenSugarAndPhosphate = findBondBetweenRnaPresetComponents(
      wizardStruct,
      rnaPresetWizardState.sugar.structure?.atoms || [],
      rnaPresetWizardState.phosphate.structure?.atoms || [],
    );

    if (
      bondBetweenSugarAndPhosphate &&
      phosphatePosition &&
      hasPhosphatePositionAttachmentPointConflict(
        phosphatePosition,
        sugarAttachmentPoints,
        phosphateAttachmentPoints,
      )
    ) {
      canSaveMonomers = false;
      presetNotifications.set(
        'rnaPresetInvalidSugarPhosphateConnectionAttachmentPoints',
        {
          type: 'error',
          message:
            NotificationMessages.rnaPresetInvalidSugarPhosphateConnectionAttachmentPoints,
        },
      );
    }

    if (
      bondBetweenSugarAndBase &&
      (sugarAttachmentPoints?.get(AttachmentPointName.R3) ||
        assignedAttachmentPointsByMonomer
          .get(rnaPresetWizardState.base)
          ?.get(AttachmentPointName.R1))
    ) {
      canSaveMonomers = false;
      presetNotifications.set(
        'rnaPresetInvalidSugarBaseConnectionAttachmentPoints',
        {
          type: 'error',
          message:
            NotificationMessages.rnaPresetInvalidSugarBaseConnectionAttachmentPoints,
        },
      );
    }

    if (presetNotifications.size > 0) {
      rnaPresetWizardStateDispatch({
        type: 'SetNotifications',
        notifications: presetNotifications,
        rnaComponentKey: 'preset',
        editor,
      });
    }

    if (
      !phosphatePosition &&
      rnaPresetWizardState.phosphate.structure?.atoms?.length
    ) {
      canSaveMonomers = false;
      rnaPresetWizardStateDispatch({
        type: 'SetErrors',
        errors: {
          phosphatePosition: true,
        },
        rnaComponentKey: 'preset',
      });
      rnaPresetWizardStateDispatch({
        type: 'SetNotifications',
        notifications: new Map([
          [
            'phosphatePositionNotSelected',
            {
              type: 'error',
              message: NotificationMessages.phosphatePositionNotSelected,
            },
          ],
        ]),
        rnaComponentKey: 'preset',
        editor,
      });
    }

    // check rna preset code
    const presetCode = rnaPresetWizardState.preset.name?.trim();
    if (presetCode) {
      // Newly assigned preset codes must use the allowed characters.
      const presetCodeRegex = /^[a-zA-Z0-9-_*]+$/;
      const presetInitialValues = monomerCreationState.presetInitialValues;
      const hasUnchangedPresetCode =
        (presetInitialValues?.mode === 'all' ||
          presetInitialValues?.mode === 'library') &&
        presetCode === presetInitialValues.sourcePreset.properties.name;
      if (
        hasUnchangedPresetCode ||
        presetCodeRegex.test(presetCode) ||
        isValidRnaPresetCopyCode(
          rnaPresetWizardState.preset.name,
          presetInitialValues?.mode ?? 'create',
          presetInitialValues?.sourcePreset?.properties.name,
        )
      ) {
        // Validate preset code uniqueness (only if format is valid)
        if (
          !monomerCreationState.presetInitialValues &&
          coreEditor.checkIfPresetCodeExists(presetCode)
        ) {
          canSaveMonomers = false;
          rnaPresetWizardStateDispatch({
            type: 'SetErrors',
            errors: {
              name: true,
            },
            rnaComponentKey: 'preset',
            editor,
          });
          rnaPresetWizardStateDispatch({
            type: 'SetNotifications',
            notifications: new Map([
              [
                'notUniquePresetCode',
                {
                  type: 'error',
                  message: NotificationMessages.notUniquePresetCode,
                },
              ],
            ]),
            rnaComponentKey: 'preset',
            editor,
          });
        }
      } else {
        canSaveMonomers = false;
        rnaPresetWizardStateDispatch({
          type: 'SetErrors',
          errors: {
            name: true,
          },
          rnaComponentKey: 'preset',
          editor,
        });
        rnaPresetWizardStateDispatch({
          type: 'SetNotifications',
          notifications: new Map([
            [
              'invalidPresetCode',
              {
                type: 'error',
                message: NotificationMessages.invalidPresetCode,
              },
            ],
          ]),
          rnaComponentKey: 'preset',
          editor,
        });
      }
    } else {
      canSaveMonomers = false;
      rnaPresetWizardStateDispatch({
        type: 'SetErrors',
        errors: {
          name: true,
        },
        rnaComponentKey: 'preset',
        editor,
      });
      rnaPresetWizardStateDispatch({
        type: 'SetNotifications',
        notifications: new Map([
          [
            'emptyMandatoryFields',
            {
              type: 'error',
              message: NotificationMessages.emptyMandatoryFields,
            },
          ],
        ]),
        rnaComponentKey: 'preset',
        editor,
      });
    }

    componentsToValidate.forEach((componentToValidate) => {
      // Next validation is copy pasted from validateMonomerWizard and extended
      // Need to move same part in separate method
      const wizardState = componentToValidate.wizardState;
      const rnaComponentKey = componentToValidate.name;

      if (
        monomerCreationState.presetInitialValues &&
        !wizardState.structure?.atoms?.length
      )
        return;

      if (!wizardState.structure) {
        KetcherLogger.error('Monomer structure is undefined');

        return;
      }

      const monomerAssignedAttachmentPoints =
        assignedAttachmentPointsByMonomer.get(wizardState);

      if (!monomerAssignedAttachmentPoints) {
        KetcherLogger.error('Monomer attachment points map is undefined');

        return;
      }

      const structure = editor.structSelected(wizardState.structure);
      const { values: valuesToSave } = wizardState;

      // Check if all mandatory properties are filled.
      // If not, skip mandatory-emptiness errors (properties will be auto-assigned),
      // but still validate format/characters of any user-entered values.
      const hasMandatoryProperties =
        hasAllMandatoryPropertiesFilled(valuesToSave);
      const initialMonomerItem =
        monomerCreationState.presetInitialValues?.initialValues[rnaComponentKey]
          ?.monomerItem;

      // Skip uniqueness checks for RNA preset components - they are saved as hidden monomers
      const { errors: inputsErrors, notifications: inputsNotifications } =
        validateInputs(
          coreEditor.monomersLibrary,
          valuesToSave,
          true,
          !hasMandatoryProperties,
          initialMonomerItem,
          initialMonomerItem?.props.MonomerFullName ??
            initialMonomerItem?.props.Name,
        );
      if (Object.keys(inputsErrors).length > 0) {
        canSaveMonomers = false;
        rnaPresetWizardStateDispatch({
          type: 'SetErrors',
          errors: inputsErrors,
          rnaComponentKey,
          editor,
        });
        rnaPresetWizardStateDispatch({
          type: 'SetNotifications',
          notifications: inputsNotifications,
          rnaComponentKey,
          editor,
        });
        return;
      }

      const structureNotifications = validateStructure(structure, editor);
      if (structureNotifications.size === 0) {
        return;
      }

      canSaveMonomers = false;
      rnaPresetWizardStateDispatch({
        type: 'SetNotifications',
        notifications: structureNotifications,
        rnaComponentKey,
        editor,
      });
    });

    return canSaveMonomers;
  };

  const validateOnSubmit = (
    assignedAttachmentPointsByMonomer: AssignedAttachmentPointsByMonomerType,
    monomersToSave: WizardState[],
    localWizardState?: WizardState,
  ) => {
    return isRnaPresetType
      ? validateRnaPresetWizard(assignedAttachmentPointsByMonomer)
      : validateMonomerWizard(
          assignedAttachmentPointsByMonomer,
          localWizardState || monomersToSave[0],
        );
  };

  const finishMonomerCreation = async (
    data: FinishNewMonomersCreationData[],
    options?: FinishNewMonomersCreationOptions,
  ) => {
    setIsSaving(true);
    try {
      if (libraryOnly) {
        await saveLibraryMonomer(ketcher, data[0], originalMonomerItem);
        editor.closeMonomerCreationWizard(true);
      } else {
        await editor.finishNewMonomersCreation(data, options);
      }
      return true;
    } catch (error) {
      KetcherLogger.error('Unable to save monomer', error);
      dispatch(
        showSnackbarNotification(
          error instanceof Error ? error.message : 'Unable to save monomer.',
        ),
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (isSaving) {
      return;
    }

    wizardStateDispatch({ type: 'ResetErrors' });
    rnaPresetWizardStateDispatch({ type: 'ResetErrors' });
    wizardStateDispatch({ type: 'ResetValidationNotifications' });
    rnaPresetWizardStateDispatch({ type: 'ResetValidationNotifications' });
    editor.setProblematicAttachmentPoints(new Set());
    editor.setProblematicAtoms(new Set());
    setHasActiveRnaPresetAtomValidationErrors(false);

    if (monomerCreationState.presetInitialValues) {
      const points: AssignedAttachmentPointsByMonomerType = new Map();
      getRnaPresetComponentKeysToSave(rnaPresetWizardState).forEach((role) => {
        points.set(
          rnaPresetWizardState[role],
          new Map(monomerCreationState.rnaComponentAttachmentPoints?.get(role)),
        );
      });
      if (!validateRnaPresetWizard(points)) return;
      try {
        const prepared = prepareRnaPresetSave(
          editor,
          rnaPresetWizardState,
          points,
          phosphatePosition,
          connectionLeavingAtoms,
        );
        await finishMonomerCreation(
          [...prepared.components.values()].map(({ data }) => data),
          {
            presetSave: prepared,
            phosphatePosition,
            isPresetSaveCurrent: () =>
              presetSaveInputsRef.current === presetSaveInputs,
          },
        );
      } catch (error) {
        dispatch(
          showSnackbarNotification(
            error instanceof Error
              ? error.message
              : 'Unable to save RNA preset.',
          ),
        );
      }
      return;
    }

    let monomersToSave = isRnaPresetType
      ? getRnaPresetComponentKeysToSave(rnaPresetWizardState).map(
          (componentKey) => rnaPresetWizardState[componentKey],
        )
      : [wizardState];
    const monomersData: FinishNewMonomersCreationData[] = [];

    if (!isRnaPresetType) {
      const selection: Selection = {
        atoms: [...editor.render.ctab.molecule.atoms.keys()],
        bonds: [...editor.render.ctab.molecule.bonds.keys()],
      };
      const currentWizardState = {
        ...wizardState,
        structure: selection,
      };
      wizardStateDispatch({
        type: 'SetStructure',
        structure: selection,
      });
      monomersToSave = [currentWizardState];
    }

    const assignedAttachmentPointsByMonomer = buildAssignedAttachmentPointsMap(
      monomersToSave,
      assignedAttachmentPoints,
      isRnaPresetType,
    );

    // validation
    const canSaveMonomers = validateOnSubmit(
      assignedAttachmentPointsByMonomer,
      monomersToSave,
      !isRnaPresetType ? monomersToSave[0] : undefined,
    );

    // save
    if (!canSaveMonomers) {
      return;
    }

    if (isRnaPresetType) {
      // fill attachment points between RNA preset components
      const struct = editor.struct();
      const baseStructure = rnaPresetWizardState.base.structure;
      const sugarStructure = rnaPresetWizardState.sugar.structure;
      const phosphateStructure = rnaPresetWizardState.phosphate.structure;

      const bondBetweenSugarAndBase =
        sugarStructure && baseStructure
          ? findBondBetweenRnaPresetComponents(
              struct,
              sugarStructure.atoms || [],
              baseStructure.atoms || [],
            )
          : undefined;
      const bondBetweenSugarAndPhosphate =
        sugarStructure && phosphateStructure
          ? findBondBetweenRnaPresetComponents(
              struct,
              sugarStructure.atoms || [],
              phosphateStructure.atoms || [],
            )
          : undefined;
      const sugarPhosphateAttachmentPointName =
        phosphatePosition === '5'
          ? AttachmentPointName.R1
          : AttachmentPointName.R2;
      const phosphateSugarAttachmentPointName =
        phosphatePosition === '5'
          ? AttachmentPointName.R2
          : AttachmentPointName.R1;

      // Helper: returns user override if set, otherwise falls back to default.
      // Composite key "<componentKey>:<apName>" disambiguates components that
      // share the same AP name (e.g. base:R1 vs phosphate:R1 at position 3').
      const monomerClassToComponentKey: Partial<
        Record<KetMonomerClass, RnaPresetComponentKey>
      > = {
        [KetMonomerClass.Base]: 'base',
        [KetMonomerClass.Sugar]: 'sugar',
        [KetMonomerClass.Phosphate]: 'phosphate',
      };
      const getConnectionLeavingAtom = (
        componentType: KetMonomerClass,
        apName: AttachmentPointName,
      ): AtomLabel => {
        const componentKey = monomerClassToComponentKey[componentType];
        const override = componentKey
          ? connectionLeavingAtoms.get(`${componentKey}:${apName}`)
          : undefined;
        return (
          override ?? getLeavingAtomForAttachmentPoint(componentType, apName)
        );
      };

      if (bondBetweenSugarAndBase && sugarStructure && baseStructure) {
        const sugarAtoms = sugarStructure.atoms || [];
        const baseAtoms = baseStructure.atoms || [];
        const sugarR3AttachmentPointAtomId = sugarAtoms.includes(
          bondBetweenSugarAndBase.begin,
        )
          ? bondBetweenSugarAndBase.begin
          : bondBetweenSugarAndBase.end;
        const sugarR3AttachmentAtom = struct.atoms.get(
          sugarR3AttachmentPointAtomId,
        );
        const baseR1AttachmentPointAtomId = baseAtoms.includes(
          bondBetweenSugarAndBase.begin,
        )
          ? bondBetweenSugarAndBase.begin
          : bondBetweenSugarAndBase.end;
        const baseR1AttachmentAtom = struct.atoms.get(
          baseR1AttachmentPointAtomId,
        );

        editor.assignConnectionPointAtom(
          baseR1AttachmentPointAtomId,
          AttachmentPointName.R1,
          assignedAttachmentPointsByMonomer.get(rnaPresetWizardState.base),
          rnaPresetWizardState.base.structure,
          true,
          getConnectionLeavingAtom(
            KetMonomerClass.Base,
            AttachmentPointName.R1,
          ),
          sugarR3AttachmentAtom?.pp,
        );
        editor.assignConnectionPointAtom(
          sugarR3AttachmentPointAtomId,
          AttachmentPointName.R3,
          assignedAttachmentPointsByMonomer.get(rnaPresetWizardState.sugar),
          rnaPresetWizardState.sugar.structure,
          true,
          getConnectionLeavingAtom(
            KetMonomerClass.Sugar,
            AttachmentPointName.R3,
          ),
          baseR1AttachmentAtom?.pp,
        );
      }

      if (
        bondBetweenSugarAndPhosphate &&
        sugarStructure &&
        phosphateStructure
      ) {
        const sugarAtoms = sugarStructure.atoms || [];
        const phosphateAtoms = phosphateStructure.atoms || [];
        const sugarPhosphateAttachmentPointAtomId = sugarAtoms.includes(
          bondBetweenSugarAndPhosphate.begin,
        )
          ? bondBetweenSugarAndPhosphate.begin
          : bondBetweenSugarAndPhosphate.end;
        const sugarPhosphateAttachmentAtom = struct.atoms.get(
          sugarPhosphateAttachmentPointAtomId,
        );
        const phosphateSugarAttachmentPointAtomId = phosphateAtoms.includes(
          bondBetweenSugarAndPhosphate.begin,
        )
          ? bondBetweenSugarAndPhosphate.begin
          : bondBetweenSugarAndPhosphate.end;
        const phosphateSugarAttachmentAtom = struct.atoms.get(
          phosphateSugarAttachmentPointAtomId,
        );

        editor.assignConnectionPointAtom(
          sugarPhosphateAttachmentPointAtomId,
          sugarPhosphateAttachmentPointName,
          assignedAttachmentPointsByMonomer.get(rnaPresetWizardState.sugar),
          rnaPresetWizardState.sugar.structure,
          true,
          getConnectionLeavingAtom(
            KetMonomerClass.Sugar,
            sugarPhosphateAttachmentPointName,
          ),
          phosphateSugarAttachmentAtom?.pp,
        );
        editor.assignConnectionPointAtom(
          phosphateSugarAttachmentPointAtomId,
          phosphateSugarAttachmentPointName,
          assignedAttachmentPointsByMonomer.get(rnaPresetWizardState.phosphate),
          rnaPresetWizardState.phosphate.structure,
          true,
          getConnectionLeavingAtom(
            KetMonomerClass.Phosphate,
            phosphateSugarAttachmentPointName,
          ),
          sugarPhosphateAttachmentAtom?.pp,
        );
      }
    }

    monomersToSave.forEach((monomerToSave) => {
      const atomIdMap = new Map<number, number>();
      const bondIdMap = new Map<number, number>();
      const structure = editor.structSelected(
        monomerToSave.structure,
        atomIdMap,
        bondIdMap,
      );
      const monomerAssignedAttachmentPoints =
        assignedAttachmentPointsByMonomer.get(monomerToSave);

      const remappedAttachmentPoints = new Map<
        AttachmentPointName,
        [number, number]
      >();
      monomerAssignedAttachmentPoints?.forEach(
        ([attachmentAtomId, leavingGroupAtomId], attachmentPointKey) => {
          const mappedAttachmentAtomId = atomIdMap.get(attachmentAtomId);
          const mappedLeavingGroupAtomId = atomIdMap.get(leavingGroupAtomId);

          if (
            !isNumber(mappedAttachmentAtomId) ||
            !isNumber(mappedLeavingGroupAtomId)
          ) {
            return;
          }

          remappedAttachmentPoints.set(attachmentPointKey, [
            mappedAttachmentAtomId,
            mappedLeavingGroupAtomId,
          ]);
        },
      );

      // Determine if this monomer should be hidden
      const shouldBeHidden = isRnaPresetType;

      // Auto-assign properties for hidden monomers
      const valuesToSave = shouldBeHidden
        ? autoAssignPropertiesForHiddenMonomer(
            monomerToSave.values,
            rnaPresetWizardState.preset.name,
          )
        : monomerToSave.values;

      const result = editor.saveNewMonomer({
        type: valuesToSave.type as KetMonomerClass,
        symbol: valuesToSave.symbol,
        name: valuesToSave.name || valuesToSave.symbol,
        naturalAnalogue: valuesToSave.naturalAnalogue,
        modificationTypes: isRnaPresetType
          ? monomerToSave.modificationTypes
          : modificationTypes.length > 0
            ? modificationTypes
            : undefined,
        aliasHELM: valuesToSave.aliasHELM,
        aliasBILN: valuesToSave.aliasBILN,
        structure,
        attachmentPoints: remappedAttachmentPoints as Map<
          AttachmentPointName,
          [number, number]
        >,
        // Mark monomers as hidden when they are part of a preset and don't have all properties filled
        hidden: shouldBeHidden,
      });

      monomersData.push({
        ...result,
        monomerStructureInWizard: monomerToSave.structure as Selection,
        atomIdMap,
      });
    });

    const saved = await finishMonomerCreation(monomersData, {
      rnaPresetName: rnaPresetWizardState.preset.name,
      phosphatePosition,
    });
    if (!saved) {
      return;
    }

    dispatch(onAction(selectRectangleAction));
    resetWizard();
    dispatch(
      showSnackbarNotification(
        isRnaPresetType
          ? NotificationMessages.creationRNASuccessful
          : originalMonomerItem
            ? 'The monomer was successfully updated in the library.'
            : NotificationMessages.creationSuccessful,
      ),
    );
  };

  const ketcherEditorRootElement = document.querySelector(
    KETCHER_ROOT_NODE_CSS_SELECTOR,
  );
  const shouldDisplayEditDialog =
    attachmentPointEditPopupData !== null && ketcherEditorRootElement !== null;
  const isPresetType = type === 'rnaPreset';

  return (
    <div
      className={styles.monomerCreationWizard}
      data-testid="monomer-creation-wizard"
    >
      <div className={styles.leftColumn} ref={leftColumnRef}>
        <p className={styles.wizardTitle}>
          <Icon name={CREATE_MONOMER_TOOL_NAME} />
          {originalMonomerItem
            ? 'Edit Monomer'
            : t('components:contextMenu.createMonomerItem')}
        </p>

        <div className={styles.notificationsArea}>
          {[...notifications.entries()].map(([id, { type, message }]) => (
            <Notification
              id={id}
              type={type}
              message={message}
              key={id}
              onDismiss={handleNotificationDismiss}
            />
          ))}
        </div>
      </div>

      <div className={styles.rightColumn}>
        <div className={styles.attributesWindow}>
          <div
            className={clsx(
              styles.attributesFields,
              selectStyles.selectContainer,
            )}
          >
            <AttributeField
              title={t('components:monomerCreationWizard.typeFieldLabel')}
              control={
                <Select
                  className={styles.input}
                  options={monomerTypeSelectOptions}
                  placeholder={t(
                    'components:monomerCreationWizard.typeFieldPlaceholder',
                  )}
                  data-testid="type-select"
                  value={type}
                  onChange={(value) => {
                    handleFieldChange('type', value);
                  }}
                  error={errors.type}
                />
              }
              required
            />
            <p className={styles.attributesTitle}>
              {t('components:monomerCreationWizard.attributesTitle')}
            </p>
            {isPresetType ? (
              <RnaPresetTabs
                wizardState={rnaPresetWizardState}
                wizardStateDispatch={rnaPresetWizardStateDispatch}
                editor={editor}
                phosphatePosition={phosphatePosition}
                onPhosphatePositionChange={handlePhosphatePositionChange}
                connectionLeavingAtoms={connectionLeavingAtoms}
                onConnectionLeavingAtomChange={
                  handleConnectionLeavingAtomChange
                }
              />
            ) : (
              <MonomerCreationWizardFields
                key={`${type}-${naturalAnalogue}`}
                wizardState={wizardState}
                initialModificationTypes={modificationTypes}
                assignedAttachmentPoints={assignedAttachmentPoints}
                onFieldChange={(fieldId: WizardFormFieldId, value: string) => {
                  handleFieldChange(fieldId, value);
                }}
                onChangeModificationTypes={(modificationTypes: string[]) => {
                  setModificationTypes(modificationTypes);
                }}
              />
            )}
          </div>
        </div>

        {shouldDisplayEditDialog &&
          createPortal(
            <AttachmentPointEditPopup
              data={attachmentPointEditPopupData}
              onNameChange={handleAttachmentPointNameChange}
              onLeavingAtomChange={handleLeavingAtomChange}
              onClose={handleAttachmentPointEditPopupClose}
              editor={editor}
            />,
            ketcherEditorRootElement,
          )}

        <div className={styles.buttonsContainer}>
          <button
            className={styles.buttonDiscard}
            onClick={handleDiscard}
            data-testid="discard-button"
            disabled={isSaving}
          >
            {t('components:monomerCreationWizard.discardButton')}
          </button>
          <button
            className={styles.buttonSubmit}
            onClick={handleSubmit}
            data-testid="submit-button"
            disabled={isSaving}
          >
            {t('components:monomerCreationWizard.submitButton')}
          </button>
        </div>
      </div>
      {showTypeChangeDialog &&
        ketcherEditorRootElement &&
        createPortal(
          <div className={styles.dialogOverlay}>
            <Dialog
              className={styles.smallDialog}
              title={t(
                'components:monomerCreationWizard.confirmTypeChangeTitle',
              )}
              withDivider={true}
              valid={() => true}
              params={{
                onOk: () => {
                  if (pendingType !== null) {
                    applyTypeChange(pendingType);
                  }
                  setPendingType(null);
                  setShowTypeChangeDialog(false);
                },
                onCancel: () => {
                  setPendingType(null);
                  setShowTypeChangeDialog(false);
                },
              }}
              buttons={['OK', 'Cancel']}
              buttonsNameMap={{
                OK: t('common:button.yes'),
                Cancel: t('common:button.cancel'),
              }}
              primaryButtons={['Cancel']}
            >
              <div className={styles.DialogMessage}>
                {t('components:monomerCreationWizard.confirmTypeChangeMessage')}
              </div>
            </Dialog>
          </div>,
          ketcherEditorRootElement,
        )}
      {leavingGroupDialogMessage &&
        ketcherEditorRootElement &&
        createPortal(
          <div className={styles.dialogOverlay}>
            <Dialog
              className={styles.smallDialog}
              title={t(
                'components:monomerCreationWizard.nonTypicalAttachmentPointsTitle',
              )}
              withDivider={true}
              valid={() => true}
              params={{
                onOk: async () => {
                  setLeavingGroupDialogMessage('');

                  const selection: Selection = {
                    atoms: [...editor.render.ctab.molecule.atoms.keys()],
                    bonds: [...editor.render.ctab.molecule.bonds.keys()],
                  };
                  wizardStateDispatch({
                    type: 'SetStructure',
                    structure: selection,
                  });

                  const atomIdMap = new Map<number, number>();
                  const bondIdMap = new Map<number, number>();
                  const structure = editor.structSelected(
                    selection,
                    atomIdMap,
                    bondIdMap,
                  );
                  const monomerData = editor.saveNewMonomer({
                    type: type as KetMonomerClass,
                    symbol,
                    name: name || symbol,
                    naturalAnalogue,
                    modificationTypes:
                      modificationTypes.length > 0
                        ? modificationTypes
                        : undefined,
                    aliasHELM,
                    aliasBILN,
                    attachmentPoints: assignedAttachmentPoints,
                    structure,
                  });

                  const saved = await finishMonomerCreation([
                    {
                      ...monomerData,
                      monomerStructureInWizard: selection,
                      atomIdMap,
                    },
                  ]);
                  if (!saved) {
                    return;
                  }

                  dispatch(onAction(selectRectangleAction));
                  resetWizard();
                },
                onCancel: () => setLeavingGroupDialogMessage(''),
              }}
              buttons={['OK', 'Cancel']}
              buttonsNameMap={{
                OK: t('common:button.yes'),
                Cancel: t('common:button.cancel'),
              }}
              primaryButtons={['Cancel']}
            >
              <div className={styles.DialogMessage}>
                {leavingGroupDialogMessage}
              </div>
            </Dialog>
          </div>,
          ketcherEditorRootElement,
        )}
    </div>
  );
};

/**
Outer wrapper that gates the wizard on the Redux `monomerCreationState`.
The internal component is mounted only while the wizard is active, which
lets it receive `monomerCreationState` (including `editInstanceInitialValues`
used to prefill the form when editing an existing monomer) as a prop and
seed its initial reducer state synchronously on mount.
*/
const MonomerCreationWizard = () => {
  const { ketcherId } = useAppContext();
  const monomerCreationState = useSelector(editorMonomerCreationStateSelector);

  if (
    !monomerCreationState ||
    !provideEditorInstance(
      monomerCreationState.presetInitialValues ? ketcherId : undefined,
    )
  ) {
    return null;
  }

  return (
    <MonomerCreationWizardInternal
      monomerCreationState={monomerCreationState}
    />
  );
};

export default MonomerCreationWizard;
