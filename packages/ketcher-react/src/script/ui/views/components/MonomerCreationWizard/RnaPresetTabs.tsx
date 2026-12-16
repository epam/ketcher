/* eslint-disable react-you-might-not-need-an-effect/no-event-handler */
import Tab from '@mui/material/Tab';
import { Icon } from 'components';
import Tabs from '@mui/material/Tabs';
import {
  type AtomLabel,
  type AttachmentPointName,
  type RnaPresetComponentKey,
  KetMonomerClass,
} from 'ketcher-core';
import {
  type ChangeEvent,
  Fragment,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  useLayoutEffect,
} from 'react';
import type {
  RnaPresetWizardAction,
  RnaPresetWizardState,
  RnaPresetWizardStatePresetFieldValue,
  StringWizardFormFieldId,
  WizardState,
} from './MonomerCreationWizard.types';
import MonomerCreationWizardFields from './MonomerCreationWizardFields';
import clsx from 'clsx';
import monomerCreationWizardStyles from './MonomerCreationWizard.module.less';
import styles from './RnaPresetTabs.module.less';
import AttributeField from './components/AttributeField/AttributeField';
import {
  editorMonomerCreationStateSelector,
  selectionSelector,
} from '../../../state/editor/selectors';
import { useSelector } from 'react-redux';
import type { Editor } from '../../../../editor';
import { isStructureContinuous } from '../../../../editor/utils/structureContinuity';
import selectStyles from '../../../component/form/Select/Select.module.less';
import {
  type RnaPresetComponentType,
  MonomerCreationMarkAsComponentAction,
} from './MonomerCreationWizard.constants';
import AttachmentPoint from './components/AttachmentPoint/AttachmentPoint';
import { useTranslation } from 'react-i18next';
import i18n from 'src/i18n/i18n';
import {
  type PhosphatePosition,
  getLeavingAtomForAttachmentPoint,
} from './RnaPresetAttachmentPointValidation';
import {
  getAttachmentPointsForRnaPresetComponent,
  getConnectionAttachmentPointAtomIdsForRnaPreset,
  getConnectionAttachmentPointsForRnaPresetComponent,
  getVisibleAttachmentPointsForRnaPreset,
} from './RnaPresetAttachmentPointsVisibility';
import {
  getRnaPresetComponentKeysToSave,
  hasRequiredRnaPresetComponents,
} from './RnaPresetStructureValidation';

interface IRnaPresetTabsProps {
  wizardState: RnaPresetWizardState;
  editor: Editor;
  wizardStateDispatch: (action: RnaPresetWizardAction) => void;
  phosphatePosition: PhosphatePosition | undefined;
  onPhosphatePositionChange: (position: PhosphatePosition) => void;
  /** User-overridden leaving atom labels for connection APs, keyed by
  "<componentKey>:<apName>". Persists across tab switches. */
  connectionLeavingAtoms?: Map<string, AtomLabel>;
  onConnectionLeavingAtomChange?: (
    apName: AttachmentPointName,
    newLeavingAtomLabel: AtomLabel,
    componentKey: RnaPresetComponentKey,
  ) => void;
}

// Active component (its tab is open): soft pale-blue shading (#8851 §2.2.2).
const ACTIVE_HIGHLIGHT_COLOR = '#CDF1FC';
// Inactive component (its tab is not open): fluorescent-cyan outline (#8851 §2.2.1).
const INACTIVE_HIGHLIGHT_COLOR = '#00EAFF';
const RNA_COMPONENT_KEYS = [
  'base',
  'sugar',
  'phosphate',
] as const satisfies readonly RnaPresetComponentKey[];
const RNA_COMPONENT_HINTS = {
  base: i18n.t('components:monomerCreationWizard.selectBaseAtoms'),
  sugar: i18n.t('components:monomerCreationWizard.selectSugarAtoms'),
  phosphate: i18n.t('components:monomerCreationWizard.selectPhosphateAtoms'),
} satisfies Record<RnaPresetComponentKey, string>;

export const RnaPresetTabs = (props: IRnaPresetTabsProps) => {
  const { t } = useTranslation(['components', 'common']);
  const [selectedTab, setSelectedTab] = useState(0);
  // Latest selectedTab, readable inside effects/callbacks without making
  // selectedTab itself a reactive trigger for them (the tab-click handler
  // already applies its own effects directly - see handleChange below).
  const selectedTabRef = useRef(selectedTab);
  useLayoutEffect(() => {
    selectedTabRef.current = selectedTab;
  });
  const structureSelection = useSelector(selectionSelector);
  const monomerCreationState = useSelector(editorMonomerCreationStateSelector);
  const hasSelectedAtoms = Boolean(structureSelection?.atoms?.length);
  const { wizardState, wizardStateDispatch, editor } = props;
  const {
    phosphatePosition,
    onPhosphatePositionChange,
    onConnectionLeavingAtomChange,
    connectionLeavingAtoms,
  } = props;
  const assignedAttachmentPoints =
    monomerCreationState?.assignedAttachmentPoints ?? new Map();
  const struct = editor.struct();
  // Memoized so the connectivity check does not re-run on every wizard
  // keystroke / tab switch.
  const isSelectionContinuous = useMemo(
    () => isStructureContinuous(struct, structureSelection),
    [struct, structureSelection],
  );

  const presetAttachmentPoints = getVisibleAttachmentPointsForRnaPreset(
    assignedAttachmentPoints,
    wizardState,
    struct,
  );
  const componentAttachmentPoints = {
    base: getAttachmentPointsForRnaPresetComponent(
      assignedAttachmentPoints,
      wizardState,
      'base',
    ),
    sugar: getAttachmentPointsForRnaPresetComponent(
      assignedAttachmentPoints,
      wizardState,
      'sugar',
    ),
    phosphate: getAttachmentPointsForRnaPresetComponent(
      assignedAttachmentPoints,
      wizardState,
      'phosphate',
    ),
  };
  monomerCreationState?.rnaComponentAttachmentPoints?.forEach((points, key) => {
    componentAttachmentPoints[key] = points;
  });
  const presetAttachmentPointMaps: Array<
    [
      RnaPresetComponentKey | undefined,
      Map<AttachmentPointName, [number, number]>,
    ]
  > = monomerCreationState?.rnaComponentAttachmentPoints
    ? [...monomerCreationState.rnaComponentAttachmentPoints]
    : [[undefined, presetAttachmentPoints]];
  const componentConnectionAttachmentPoints = {
    base: getConnectionAttachmentPointsForRnaPresetComponent(
      wizardState,
      struct,
      'base',
      phosphatePosition,
    ),
    sugar: getConnectionAttachmentPointsForRnaPresetComponent(
      wizardState,
      struct,
      'sugar',
      phosphatePosition,
    ),
    phosphate: getConnectionAttachmentPointsForRnaPresetComponent(
      wizardState,
      struct,
      'phosphate',
      phosphatePosition,
    ),
  };
  const readonlyComponentAttachmentPoints = {
    base: componentConnectionAttachmentPoints.base.map((name) => ({
      name,
      leavingAtomLabel:
        connectionLeavingAtoms?.get(`base:${name}`) ??
        getLeavingAtomForAttachmentPoint(KetMonomerClass.Base, name),
    })),
    sugar: componentConnectionAttachmentPoints.sugar.map((name) => ({
      name,
      leavingAtomLabel:
        connectionLeavingAtoms?.get(`sugar:${name}`) ??
        getLeavingAtomForAttachmentPoint(KetMonomerClass.Sugar, name),
    })),
    phosphate: componentConnectionAttachmentPoints.phosphate.map((name) => ({
      name,
      leavingAtomLabel:
        connectionLeavingAtoms?.get(`phosphate:${name}`) ??
        getLeavingAtomForAttachmentPoint(KetMonomerClass.Phosphate, name),
    })),
  };

  const applyHighlights = useCallback(
    (activeTabIndex: number) => {
      editor.highlights.clear();

      // Apply highlights for all components based on whether they're active or not
      RNA_COMPONENT_KEYS.forEach((componentKey, index) => {
        const componentState = wizardState[componentKey];
        if (!componentState?.structure) {
          return;
        }

        const isActiveTab = index + 1 === activeTabIndex;
        const highlightColor = isActiveTab
          ? ACTIVE_HIGHLIGHT_COLOR
          : INACTIVE_HIGHLIGHT_COLOR;

        editor.highlights.create({
          atoms: componentState.structure.atoms || [],
          bonds: componentState.structure.bonds || [],
          rgroupAttachmentPoints: [],
          color: highlightColor,
          // Active tab → filled shading; other tabs → stroked outline.
          outline: !isActiveTab,
        });
      });
    },
    [editor, wizardState],
  );

  // Keep all inter-component connection points visible while editing any tab.
  const syncConnectionAttachmentPoints = useCallback(
    (tab: number) => {
      editor.setVisibleAssignedAttachmentPoints(undefined);
      if (monomerCreationState?.rnaComponentAttachmentPoints) {
        editor.setRnaComponentAttachmentPoints(
          RNA_COMPONENT_KEYS[tab - 1],
          new Map(
            RNA_COMPONENT_KEYS.map((key) => [
              key,
              getConnectionAttachmentPointAtomIdsForRnaPreset(
                wizardState,
                struct,
                phosphatePosition,
                key,
              ),
            ]),
          ),
        );
      }
      editor.setConnectionAttachmentPoints(
        getConnectionAttachmentPointAtomIdsForRnaPreset(
          wizardState,
          struct,
          phosphatePosition,
        ),
      );
    },
    [
      editor,
      struct,
      wizardState,
      phosphatePosition,
      monomerCreationState?.rnaComponentAttachmentPoints,
    ],
  );

  const handleChange = (_, newValue: number) => {
    setSelectedTab(newValue);
    applyHighlights(newValue);
    syncConnectionAttachmentPoints(newValue);

    // Clearing the canvas selection when switching to a tab whose component
    // already has a structure is part of the tab-switch action itself, so it
    // runs here directly instead of in a effect keyed off selectedTab.
    const newTabStructure =
      wizardState[RNA_COMPONENT_KEYS[newValue - 1]]?.structure;
    if (newTabStructure) {
      editor.selection(null);
    }
  };

  const handleFieldChange = (
    fieldId: StringWizardFormFieldId,
    value: KetMonomerClass | string,
    rnaComponentKey: RnaPresetComponentKey | 'preset',
  ) => {
    wizardStateDispatch({
      type: 'SetFieldValue',
      fieldId,
      value,
      rnaComponentKey,
      editor,
    });
  };

  const handleClickCreateComponent = useCallback(
    (rnaComponentKey: RnaPresetComponentKey) => {
      const selection = editor.explicitSelected();
      const atomIds = selection?.atoms || [];
      const bondIds = selection?.bonds || [];

      editor.markAsRnaComponent(rnaComponentKey, atomIds, bondIds);
    },
    [editor],
  );

  const handlePhosphatePositionChange = (position: PhosphatePosition) => {
    onPhosphatePositionChange(position);
  };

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

  const handleAttachmentPointRemove = (name: AttachmentPointName) => {
    editor.removeAttachmentPoint(name);
  };

  // Re-syncs highlights/selection when the active component's structure is
  // assigned asynchronously (the Editor marks atoms as a component, then
  // notifies the wizard through a window event handled by the parent, which
  // flows back down here as an updated `wizardState` prop on a later render).
  // Tab switching itself is handled directly in handleChange above, so the
  // active tab is read from the ref rather than depending on `selectedTab`.
  useEffect(() => {
    const activeTabStructure =
      wizardState[RNA_COMPONENT_KEYS[selectedTabRef.current - 1]]?.structure;

    if (!activeTabStructure) {
      return;
    }

    applyHighlights(selectedTabRef.current);
    editor.selection(null);
  }, [applyHighlights, editor, wizardState]);

  // Re-syncs connection attachment points when wizard state, struct, or
  // phosphate position change for reasons other than a tab switch (e.g. a
  // component structure or the phosphate position updating asynchronously).
  // Tab switching itself is handled directly in handleChange above.
  useLayoutEffect(() => {
    syncConnectionAttachmentPoints(selectedTabRef.current);
  }, [syncConnectionAttachmentPoints]);

  useEffect(() => {
    const highlightedStruct = editor.struct();
    return () => {
      if (editor.struct() === highlightedStruct) editor.highlights.clear();
    };
  }, [editor]);

  useEffect(() => {
    const handleMarkAsComponent = (event: Event) => {
      const componentType = (event as CustomEvent<RnaPresetComponentType>)
        .detail;
      const tabIndex = RNA_COMPONENT_KEYS.indexOf(componentType) + 1;

      // First, mark the structure as the component
      handleClickCreateComponent(componentType);

      // Then, switch to the appropriate tab
      setSelectedTab(tabIndex);
      applyHighlights(selectedTab);
    };

    globalThis.addEventListener(
      MonomerCreationMarkAsComponentAction,
      handleMarkAsComponent,
    );

    return () => {
      globalThis.removeEventListener(
        MonomerCreationMarkAsComponentAction,
        handleMarkAsComponent,
      );
    };
  }, [wizardState, handleClickCreateComponent, applyHighlights, selectedTab]);

  const hasErrorInTab = (
    wizardState: WizardState | RnaPresetWizardStatePresetFieldValue,
  ) => {
    return Object.values(wizardState.errors).some(Boolean);
  };
  // A "missing components" error must colour only the tabs of the components
  // that are actually missing — not every component tab, and not the Preset
  // (overview) tab. A valid preset is sugar (mandatory) plus base and/or
  // phosphate; marking the required components clears the state immediately (#10247).
  const hasMissingComponentsError =
    Boolean(wizardState.preset.errors.components) &&
    !hasRequiredRnaPresetComponents(wizardState);
  const definedComponentKeys = getRnaPresetComponentKeysToSave(wizardState);
  const isMissingComponentTab = (componentKey: RnaPresetComponentKey) =>
    hasMissingComponentsError && !definedComponentKeys.includes(componentKey);
  // The Preset tab reflects only its own errors (e.g. the Code field), never the
  // whole-preset "missing components" error.
  const hasPresetOwnError = Object.entries(wizardState.preset.errors).some(
    ([errorKey, errorValue]) =>
      errorKey !== 'components' && Boolean(errorValue),
  );

  return (
    <div>
      <Tabs
        className={styles.styledTabsWrapper}
        value={selectedTab}
        onChange={handleChange}
      >
        <Tab
          className={clsx(
            styles.styledTab,
            hasPresetOwnError && styles.errorTab,
          )}
          data-testid="nucleotide-preset-tab"
          label={
            <div className={styles.tabLabel}>
              {t('components:monomerCreationWizard.presetTab')}
            </div>
          }
          icon={<Icon name="preset" />}
        />
        <Tab
          className={clsx(
            styles.styledTab,
            (hasErrorInTab(wizardState.base) ||
              isMissingComponentTab('base')) &&
              styles.errorTab,
          )}
          data-testid="nucleotide-base-tab"
          label={
            <div className={styles.tabLabel}>
              {t('common:monomerType.base')}
            </div>
          }
          icon={<Icon name="base" />}
        />
        <Tab
          className={clsx(
            styles.styledTab,
            (hasErrorInTab(wizardState.sugar) ||
              isMissingComponentTab('sugar')) &&
              styles.errorTab,
          )}
          data-testid="nucleotide-sugar-tab"
          label={
            <div className={styles.tabLabel}>
              {t('common:monomerType.sugar')}
            </div>
          }
          icon={<Icon name="sugar" />}
        />
        <Tab
          className={clsx(
            styles.styledTab,
            (hasErrorInTab(wizardState.phosphate) ||
              isMissingComponentTab('phosphate')) &&
              styles.errorTab,
          )}
          data-testid="nucleotide-phosphate-tab"
          label={
            <div className={styles.tabLabel}>
              {t('common:monomerType.phosphate')}
            </div>
          }
          icon={<Icon name="phosphate" />}
        />
      </Tabs>
      <div className={styles.tabsContentWrapper}>
        {selectedTab === 0 && (
          <>
            <AttributeField
              title={t('components:monomerCreationWizard.codeFieldLabel')}
              titleTestId="code-label"
              control={
                <input
                  type="text"
                  className={clsx(
                    monomerCreationWizardStyles.input,
                    wizardState.preset.errors.name &&
                      monomerCreationWizardStyles.inputError,
                  )}
                  placeholder={t(
                    'components:monomerCreationWizard.nameFieldPlaceholder',
                  )}
                  value={wizardState.preset.name}
                  data-testid="code-input"
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    handleFieldChange('name', event.target.value, 'preset')
                  }
                />
              }
              required
            />
            <div className={monomerCreationWizardStyles.divider} />
            <div
              className={clsx(
                monomerCreationWizardStyles.attributesFields,
                selectStyles.selectContainer,
              )}
            >
              <div
                className={monomerCreationWizardStyles.attachmentPointsHeader}
              >
                <p
                  className={monomerCreationWizardStyles.attachmentPointsTitle}
                >
                  {t('components:monomerCreationWizard.attachmentPointsTitle')}
                </p>
                <span
                  className={
                    monomerCreationWizardStyles.attachmentPointInfoIcon
                  }
                  title={t(
                    'components:monomerCreationWizard.attachmentPointInfoText',
                  )}
                  data-testid="attachment-point-info-icon"
                >
                  <Icon name="about" />
                </span>
              </div>
              {presetAttachmentPointMaps.some(
                ([, points]) => points.size > 0,
              ) && (
                <div className={monomerCreationWizardStyles.attachmentPoints}>
                  {presetAttachmentPointMaps.flatMap(([componentKey, points]) =>
                    [...points.entries()].map(([name, atomPair]) => (
                      <AttachmentPoint
                        name={name}
                        editor={editor}
                        componentKey={componentKey}
                        onNameChange={handleAttachmentPointNameChange}
                        onLeavingAtomChange={handleLeavingAtomChange}
                        onRemove={handleAttachmentPointRemove}
                        key={`${name}-${atomPair[0]}-${atomPair[1]}`}
                      />
                    )),
                  )}
                </div>
              )}
            </div>
          </>
        )}
        {RNA_COMPONENT_KEYS.map((rnaComponentKey, index) => {
          return (
            index + 1 === selectedTab && (
              <Fragment key={rnaComponentKey}>
                <div className={styles.createComponentWrapper}>
                  <div>{RNA_COMPONENT_HINTS[rnaComponentKey]}</div>
                  <button
                    data-testid={`Mark-as-${rnaComponentKey}-button`}
                    className={clsx(
                      monomerCreationWizardStyles.buttonSubmit,
                      styles.createComponentButton,
                    )}
                    disabled={!hasSelectedAtoms || !isSelectionContinuous}
                    onClick={() => handleClickCreateComponent(rnaComponentKey)}
                  >
                    {t('components:monomerCreationWizard.markAsComponent', {
                      component: rnaComponentKey,
                    })}
                  </button>
                </div>
                <MonomerCreationWizardFields
                  componentKey={
                    monomerCreationState?.rnaComponentAttachmentPoints
                      ? rnaComponentKey
                      : undefined
                  }
                  key={`${rnaComponentKey}-${wizardState[rnaComponentKey].values.naturalAnalogue}`}
                  initialModificationTypes={
                    wizardState[rnaComponentKey].modificationTypes
                  }
                  onChangeModificationTypes={(modificationTypes) => {
                    wizardStateDispatch({
                      type: 'SetModificationTypes',
                      rnaComponentKey,
                      modificationTypes,
                    });
                  }}
                  assignedAttachmentPoints={
                    componentAttachmentPoints[rnaComponentKey]
                  }
                  readonlyAttachmentPoints={
                    readonlyComponentAttachmentPoints[rnaComponentKey]
                  }
                  showNaturalAnalogue={rnaComponentKey === 'base'}
                  attachmentPointsExtra={
                    rnaComponentKey === 'phosphate' ? (
                      <AttributeField
                        title={t(
                          'components:monomerCreationWizard.positionFieldLabel',
                        )}
                        required
                        control={
                          <div
                            data-testid="phosphate-position-picker"
                            className={clsx(
                              styles.phosphatePositionPicker,
                              wizardState.preset.errors.phosphatePosition &&
                                styles.phosphatePositionPickerError,
                            )}
                          >
                            <button
                              type="button"
                              className={clsx(
                                styles.phosphatePositionButton,
                                phosphatePosition === '5' &&
                                  styles.phosphatePositionButtonActive,
                              )}
                              data-testid="phosphate-position-5-button"
                              aria-pressed={phosphatePosition === '5'}
                              onClick={() => handlePhosphatePositionChange('5')}
                            >
                              <Icon
                                name="preset-left-phosphate"
                                className={styles.phosphatePositionIcon}
                              />
                              <span
                                className={styles.phosphatePositionButtonLabel}
                              >
                                {t(
                                  'components:monomerCreationWizard.phosphatePositionLeft',
                                )}
                              </span>
                            </button>
                            <button
                              type="button"
                              className={clsx(
                                styles.phosphatePositionButton,
                                phosphatePosition === '3' &&
                                  styles.phosphatePositionButtonActive,
                              )}
                              data-testid="phosphate-position-3-button"
                              aria-pressed={phosphatePosition === '3'}
                              onClick={() => handlePhosphatePositionChange('3')}
                            >
                              <Icon
                                name="preset-right-phosphate"
                                className={styles.phosphatePositionIcon}
                              />
                              <span
                                className={styles.phosphatePositionButtonLabel}
                              >
                                {t(
                                  'components:monomerCreationWizard.phosphatePositionRight',
                                )}
                              </span>
                            </button>
                          </div>
                        }
                      />
                    ) : null
                  }
                  onFieldChange={(
                    fieldId: StringWizardFormFieldId,
                    value: string,
                  ) => {
                    handleFieldChange(fieldId, value, rnaComponentKey);
                  }}
                  onReadonlyLeavingAtomChange={
                    onConnectionLeavingAtomChange
                      ? (apName, newLabel) =>
                          onConnectionLeavingAtomChange(
                            apName,
                            newLabel,
                            rnaComponentKey,
                          )
                      : undefined
                  }
                  wizardState={wizardState[rnaComponentKey]}
                />
              </Fragment>
            )
          );
        })}
      </div>
    </div>
  );
};
