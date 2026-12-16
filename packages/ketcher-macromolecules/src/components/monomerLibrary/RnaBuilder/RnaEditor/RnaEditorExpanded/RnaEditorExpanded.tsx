/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { useTranslation } from 'react-i18next';
import {
  BASE_MODIFICATION_DISABLED_IN_SYNC_MODE,
  buildRnaPresetConnections,
  getRnaPresetPhosphatePosition,
  type IRnaPreset,
  KetTemplateType,
  RnaPhosphatePosition,
  setMonomerGroupTemplatePrefix,
  SettingsManager,
} from 'ketcher-core';
import { MonomerGroups } from 'src/constants';
import { GroupBlock } from './GroupBlock';
import {
  ButtonsContainer,
  CompactViewName,
  GroupsContainer,
  NameContainer,
  NameInput,
  NameLine,
  PresetName,
  RnaEditorExpandedContainer,
  StyledButton,
} from './styles';
import { IRnaEditorExpandedProps } from 'components/monomerLibrary/RnaBuilder/RnaEditor/RnaEditorExpanded/types';
import { useDispatch, useStore } from 'react-redux';
import {
  monomerGroupToPresetGroup,
  RnaBuilderPresetsItem,
  savePreset,
  selectActivePreset,
  selectSequenceSelection,
  selectSequenceSelectionName,
  selectCurrentMonomerGroup,
  selectActivePresetMonomerGroup,
  selectActiveRnaBuilderItem,
  isRnaBaseModificationBlocked,
  isRnaPresetReadyToSave,
  selectAllPresets,
  setActivePreset,
  setActiveRnaBuilderItem,
  setIsEditMode,
  selectPresetFullName,
  setUniqueNameError,
  setInvalidPresetNameError,
  isActiveRnaPresetNewAndEmpty,
  selectPresetBeforeDuplicate,
  recalculateRnaBuilderValidations,
  setActiveMonomerKey,
  selectRnaBuilderSlice,
} from 'state/rna-builder';
import { transformRnaPresetToRnaLabeledPreset } from 'state/rna-builder/rnaBuilderSlice.helper';
import type { RootState } from 'state/store';
import { useAppSelector, useIsCompactView, useLayoutMode } from 'hooks';
import {
  scrollToSelectedMonomer,
  scrollToSelectedPreset,
} from 'components/monomerLibrary/RnaBuilder/RnaEditor/RnaEditorScroll';
import { getMonomerUniqueKey } from 'state/library';
import { getPresets, getRnaPresetKey } from 'helpers/getPreset';
import { selectEditor, isRnaBuilderSequenceEditMode } from 'state/common';
import {
  ChangeEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  generateSequenceSelectionGroupNames,
  generateSequenceSelectionName,
  resetRnaBuilder,
  isUpdateSequenceConfirmationNeeded,
  resetRnaBuilderAfterSequenceUpdate,
} from 'components/monomerLibrary/RnaBuilder/RnaEditor/RnaEditorExpanded/helpers';
import { openErrorModal, openModal } from 'state/modal';
import {
  getCountOfMirroredNucleoelements,
  getCountOfNucleoelements,
} from 'helpers/countNucleoelents';
import clsx from 'clsx';
import Tooltip from '@mui/material/Tooltip';
import {
  getPhosphatePositionAvailability,
  isValidPresetName,
} from 'helpers/rnaValidations';
import { Icon } from 'ketcher-react';
import styles from './RnaEditorExpanded.module.less';

type SequenceSelectionGroupNames = {
  [MonomerGroups.SUGARS]: string;
  [MonomerGroups.BASES]: string;
  [MonomerGroups.PHOSPHATES]: string;
};

export const RnaEditorExpanded = ({
  isEditMode,
  onDuplicate,
}: IRnaEditorExpandedProps) => {
  const { t } = useTranslation(['macromoleculesDialogs', 'common']);
  const { getState } = useStore<RootState>();
  const groupsData = [
    {
      groupName: MonomerGroups.SUGARS,
      iconName: 'sugar',
      testId: 'rna-builder-slot--sugar',
    },
    {
      groupName: MonomerGroups.BASES,
      iconName: 'base',
      testId: 'rna-builder-slot--base',
    },
    {
      groupName: MonomerGroups.PHOSPHATES,
      iconName: 'phosphate',
      testId: 'rna-builder-slot--phosphate',
    },
  ] as const;

  const dispatch = useDispatch();
  const isSequenceMode = useLayoutMode() === 'sequence-layout-mode';
  const activePreset = useAppSelector(selectActivePreset);
  const isActivePresetEmpty = useAppSelector(isActiveRnaPresetNewAndEmpty);
  const presetBeforeDuplicate = useAppSelector(selectPresetBeforeDuplicate);
  const activeMonomerGroup = useAppSelector(selectActiveRnaBuilderItem);
  const editor = useAppSelector(selectEditor);
  const presets = useAppSelector(selectAllPresets);
  const activePresetMonomerGroup = useAppSelector(
    selectActivePresetMonomerGroup,
  );
  const [newPreset, setNewPreset] = useState(activePreset);
  const [prevActivePreset, setPrevActivePreset] = useState(activePreset);
  const presetSaveRequest = useRef(0);
  const pendingScrollTimeouts = useRef(
    new Set<ReturnType<typeof setTimeout>>(),
  );

  useEffect(() => {
    const timeouts = pendingScrollTimeouts.current;
    return () => {
      timeouts.forEach((timeout) => clearTimeout(timeout));
      timeouts.clear();
    };
  }, []);

  const scheduleLibraryScroll = (callback: () => void, delay: number) => {
    const timeout = setTimeout(() => {
      pendingScrollTimeouts.current.delete(timeout);
      callback();
    }, delay);
    pendingScrollTimeouts.current.add(timeout);
  };

  const [selectedPhosphatePosition, setSelectedPhosphatePosition] = useState<
    RnaPhosphatePosition | undefined
  >(
    activePreset?.connections?.length
      ? getRnaPresetPhosphatePosition(activePreset)
      : undefined,
  );

  const resolvePhosphatePosition = (
    preset: typeof newPreset,
  ): RnaPhosphatePosition | undefined => {
    if (!preset?.phosphate) {
      return undefined;
    }

    const {
      is3PrimeAvailable: isRightPositionAvailable,
      is5PrimeAvailable: isLeftPositionAvailable,
    } = getPhosphatePositionAvailability(preset);

    if (selectedPhosphatePosition === 'left' && isLeftPositionAvailable) {
      return 'left';
    }

    if (selectedPhosphatePosition === 'right' && isRightPositionAvailable) {
      return 'right';
    }

    if (preset.connections?.length) {
      const presetPhosphatePosition = getRnaPresetPhosphatePosition(preset);

      if (
        (presetPhosphatePosition === 'left' && isLeftPositionAvailable) ||
        (presetPhosphatePosition === 'right' && isRightPositionAvailable)
      ) {
        return presetPhosphatePosition;
      }
    }

    if (isSequenceMode && isRightPositionAvailable) {
      return 'right';
    }

    if (isLeftPositionAvailable && !isRightPositionAvailable) {
      return 'left';
    }

    if (isRightPositionAvailable && !isLeftPositionAvailable) {
      return 'right';
    }

    return undefined;
  };

  const activePresetGroupItem = activePresetMonomerGroup?.groupItem;

  const sequenceSelection = useAppSelector(selectSequenceSelection);
  const sequenceSelectionName = useAppSelector(selectSequenceSelectionName);
  const isSequenceEditInRNABuilderMode = useAppSelector(
    isRnaBuilderSequenceEditMode,
  );
  const isBaseModificationBlocked = useAppSelector(
    isRnaBaseModificationBlocked,
  );
  const [isSequenceSelectionUpdated, setIsSequenceSelectionUpdated] =
    useState<boolean>(false);
  const [
    lastAppliedPresetMonomerGroupItem,
    setLastAppliedPresetMonomerGroupItem,
  ] = useState(activePresetGroupItem);
  const [isPreviousEditMode, setIsPreviousEditMode] = useState(isEditMode);
  const [appliedPresetSync, setAppliedPresetSync] = useState<{
    initialized: boolean;
    item: typeof activePresetGroupItem;
    isSequenceEdit: boolean;
  }>({
    initialized: false,
    item: undefined,
    isSequenceEdit: isSequenceEditInRNABuilderMode,
  });
  const sequenceSelectionGroupNames: SequenceSelectionGroupNames | undefined =
    generateSequenceSelectionGroupNames(sequenceSelection);
  const displayedSequenceSelectionName =
    sequenceSelection && getCountOfNucleoelements(sequenceSelection) === 1
      ? generateSequenceSelectionName(sequenceSelection)
      : sequenceSelectionName;
  if (isEditMode !== isPreviousEditMode) {
    setIsPreviousEditMode(isEditMode);
    if (isEditMode) {
      setLastAppliedPresetMonomerGroupItem(activePresetGroupItem);
      setIsSequenceSelectionUpdated(false);
    }
  } else if (
    isEditMode &&
    activePresetGroupItem &&
    activePresetGroupItem !== lastAppliedPresetMonomerGroupItem &&
    activeMonomerGroup !== RnaBuilderPresetsItem.Presets
  ) {
    setLastAppliedPresetMonomerGroupItem(activePresetGroupItem);
    if (isSequenceEditInRNABuilderMode) {
      setIsSequenceSelectionUpdated(true);
    }
  }
  const phosphatePosition = resolvePhosphatePosition(newPreset);
  const { is3PrimeAvailable, is5PrimeAvailable } =
    getPhosphatePositionAvailability(newPreset || {});
  const isPhosphateOrientationRequired =
    Boolean(newPreset?.phosphate) && is3PrimeAvailable && is5PrimeAvailable;
  const saveButtonDisabledByPhosphatePosition =
    !phosphatePosition && isPhosphateOrientationRequired;
  const saveButtonDisabledTooltip = saveButtonDisabledByPhosphatePosition
    ? t('monomerLibrary.saveDisabledPhosphateTooltip')
    : '';
  const phosphatePositionDisabledTooltip = {
    left: t('monomerLibrary.phosphateDisabledLeftTooltip'),
    right: t('monomerLibrary.phosphateDisabledRightTooltip'),
  };

  if (activePreset !== prevActivePreset) {
    setPrevActivePreset(activePreset);
    setNewPreset(activePreset);
    setSelectedPhosphatePosition(
      activePreset?.connections?.length
        ? getRnaPresetPhosphatePosition(activePreset)
        : undefined,
    );
  }

  const shouldApplySelectedMonomerGroup =
    activeMonomerGroup !== RnaBuilderPresetsItem.Presets && isEditMode;
  const hasPresetSyncChanged =
    !appliedPresetSync.initialized ||
    appliedPresetSync.item !== activePresetGroupItem ||
    appliedPresetSync.isSequenceEdit !== isSequenceEditInRNABuilderMode;

  if (hasPresetSyncChanged) {
    setAppliedPresetSync({
      initialized: true,
      item: activePresetGroupItem,
      isSequenceEdit: isSequenceEditInRNABuilderMode,
    });

    if (shouldApplySelectedMonomerGroup && !isSequenceEditInRNABuilderMode) {
      setNewPreset((currentPreset) => {
        const updatedPreset = activePresetGroupItem
          ? {
              ...currentPreset,
              [monomerGroupToPresetGroup[
                activePresetMonomerGroup?.groupName ?? ''
              ]]: activePresetGroupItem,
            }
          : currentPreset;
        const presetFullName = updatedPreset.editedName
          ? updatedPreset.name
          : selectPresetFullName(updatedPreset);

        return { ...updatedPreset, name: presetFullName };
      });
    }
  }

  const scrollToActiveItemInLibrary = (selectedGroup, selectedMonomer) => {
    if (selectedGroup === RnaBuilderPresetsItem.Presets) {
      scrollToSelectedPreset(newPreset?.name, newPreset?.id);
      if (newPreset) {
        editor?.events.selectPreset.dispatch(newPreset);
      }
      return;
    }

    const activeMonomerInSelectedGroup =
      newPreset[monomerGroupToPresetGroup[selectedGroup]];

    if (activeMonomerInSelectedGroup) {
      scrollToSelectedMonomer(
        getMonomerUniqueKey(activeMonomerInSelectedGroup),
      );
    } else if (selectedMonomer) {
      scrollToSelectedMonomer(selectedMonomer);
    }
  };

  const selectGroup = (selectedGroup) => {
    if (
      isBaseModificationBlocked &&
      isSequenceEditInRNABuilderMode &&
      selectedGroup === MonomerGroups.BASES
    ) {
      editor?.events.error.dispatch(BASE_MODIFICATION_DISABLED_IN_SYNC_MODE);
    }

    const selectedRNAPartMonomer = selectCurrentMonomerGroup(
      newPreset,
      selectedGroup,
    );

    if (selectedRNAPartMonomer && !isSequenceMode) {
      editor?.events.selectMonomer.dispatch(selectedRNAPartMonomer);
    }

    const activeMonomer = selectCurrentMonomerGroup(newPreset, selectedGroup);
    if (activeMonomer) {
      dispatch(setActiveMonomerKey(getMonomerUniqueKey(activeMonomer)));
    }

    dispatch(setActiveRnaBuilderItem(selectedGroup));
    dispatch(
      recalculateRnaBuilderValidations({
        rnaPreset: newPreset,
        isEditMode,
        selectedPhosphatePosition,
      }),
    );

    // If all the selected nodes in sequence have the same base, set the monomer as active in the library
    let selectedMonomer = '';
    if (isSequenceEditInRNABuilderMode && sequenceSelection.length > 0) {
      const firstBaseLabel = sequenceSelection[0].baseLabel;
      const allBasesSame =
        firstBaseLabel &&
        sequenceSelection.every((node) => node.baseLabel === firstBaseLabel);

      if (allBasesSame) {
        const baseMonomerItem = sequenceSelection[0].rnaBaseMonomerItem;
        if (baseMonomerItem) {
          selectedMonomer = getMonomerUniqueKey(baseMonomerItem);
          dispatch(setActiveMonomerKey(selectedMonomer));
        }
      }
    }

    /*
     * setTimeout is needed here to wait for the selected group to be switched first (in tab or accordion view)
     * Then scroll to the selected item in the library will be possible, otherwise it won't be present in the DOM
     * Perhaps not the best approach, consider refactoring
     */
    scheduleLibraryScroll(
      () => scrollToActiveItemInLibrary(selectedGroup, selectedMonomer),
      100,
    );
  };

  const onChangeName = (event: ChangeEvent<HTMLInputElement>) => {
    if (!isEditMode) {
      return;
    }

    const newPresetName = event.target.value;
    presetSaveRequest.current += 1;
    setNewPreset({
      ...newPreset,
      name: newPresetName.trim(),
      editedName: true,
    });
  };

  const setPhosphatePosition = (position?: RnaPhosphatePosition) => {
    presetSaveRequest.current += 1;
    setSelectedPhosphatePosition(position);
    dispatch(
      recalculateRnaBuilderValidations({
        rnaPreset: newPreset,
        isEditMode,
        selectedPhosphatePosition: position,
      }),
    );
  };

  const renderPhosphateTriggerIcon = (
    position: RnaPhosphatePosition,
    isActive = false,
    shouldHighlightOnHover = false,
  ) => {
    return (
      <div
        className={clsx(
          styles.phosphatePositionIconWrapper,
          isActive && styles.active,
          shouldHighlightOnHover && styles.hover,
        )}
      >
        {position === 'left' ? (
          <Icon name="preset-left-phosphate" />
        ) : (
          <Icon name="preset-right-phosphate" />
        )}
      </div>
    );
  };

  const getPhosphatePositionTooltip = (position: RnaPhosphatePosition) =>
    position === 'left'
      ? t('monomerLibrary.phosphateOnLeft')
      : t('monomerLibrary.phosphateOnRight');

  const renderPhosphatePositionOption = (
    position: RnaPhosphatePosition,
    isDisabled: boolean,
  ) => {
    let tooltip: string;
    if (isDisabled) {
      tooltip = phosphatePositionDisabledTooltip[position];
    } else if (selectedPhosphatePosition === position) {
      tooltip = getPhosphatePositionTooltip(position);
    } else {
      tooltip =
        position === 'left'
          ? t('monomerLibrary.switchToLeft')
          : t('monomerLibrary.switchToRight');
    }

    return (
      <Tooltip key={position} title={tooltip}>
        <span>
          <button
            type="button"
            className={clsx(
              styles.phosphatePositionOption,
              isDisabled && styles.phosphatePositionOptionDisabled,
            )}
            disabled={isDisabled}
            onClick={() => {
              setPhosphatePosition(position);
            }}
          >
            {renderPhosphateTriggerIcon(position, false, true)}
          </button>
        </span>
      </Tooltip>
    );
  };

  const renderPhosphatePositionSelector = (position?: RnaPhosphatePosition) => {
    // In "Modify in RNA Builder" (sequence edit) mode the phosphate position is
    // read-only: the picker is shown but disabled and always indicates 3'/right,
    // since for the purposes of sequence mode a preset always keeps the
    // phosphate on the right — req 5.1/5.2 of #9120.
    const isPhosphatePositionReadOnly = isSequenceEditInRNABuilderMode;
    const isTriggerDisabled =
      isPhosphatePositionReadOnly || (!is5PrimeAvailable && !is3PrimeAvailable);
    const triggerPosition = isPhosphatePositionReadOnly
      ? 'right'
      : (position ?? selectedPhosphatePosition ?? 'right');
    const isPhosphateGroupActive =
      !isPhosphatePositionReadOnly &&
      activeMonomerGroup === MonomerGroups.PHOSPHATES;
    const shouldShowPhosphatePositionTooltip =
      !isEditMode || !isPhosphateGroupActive;

    return (
      <div
        className={clsx(
          styles.phosphatePositionIconWrapperOnPresetCard,
          isPhosphateGroupActive &&
            !isTriggerDisabled &&
            styles.phosphatePositionIconWrapperOnPresetCardActive,
        )}
      >
        <Tooltip
          title={
            shouldShowPhosphatePositionTooltip
              ? getPhosphatePositionTooltip(triggerPosition)
              : ''
          }
        >
          <span>
            <button
              type="button"
              className={styles.phosphatePositionTrigger}
              disabled={isTriggerDisabled}
              aria-label={t('monomerLibrary.selectPhosphatePositionAriaLabel')}
            >
              {renderPhosphateTriggerIcon(
                triggerPosition,
                isPhosphateGroupActive,
              )}
            </button>
          </span>
        </Tooltip>
        {isTriggerDisabled || shouldShowPhosphatePositionTooltip ? undefined : (
          <div className={styles.phosphatePositionSelector}>
            {renderPhosphatePositionOption('left', !is5PrimeAvailable)}
            {renderPhosphatePositionOption('right', !is3PrimeAvailable)}
          </div>
        )}
      </div>
    );
  };

  const onUpdateSequence = useCallback(() => {
    if (
      isUpdateSequenceConfirmationNeeded(
        getCountOfNucleoelements(sequenceSelection),
        getCountOfMirroredNucleoelements(editor, sequenceSelection),
      )
    ) {
      dispatch(openModal('updateSequenceInRNABuilder'));
    } else {
      editor?.events.modifySequenceInRnaBuilder.dispatch(sequenceSelection);
      resetRnaBuilderAfterSequenceUpdate(dispatch, editor);
    }
  }, [dispatch, editor, sequenceSelection]);

  const onSave = () => {
    const presetName = newPreset?.name;
    if (!presetName) {
      return;
    }
    if (newPreset.editedName && !isValidPresetName(presetName)) {
      dispatch(setInvalidPresetNameError(presetName));
      return;
    }

    const resolvedPhosphatePosition = resolvePhosphatePosition(newPreset);

    if (!resolvedPhosphatePosition && newPreset?.phosphate) {
      return;
    }

    const presetToSave = {
      ...newPreset,
      connections: buildRnaPresetConnections(
        newPreset,
        resolvedPhosphatePosition,
      ),
    };

    const presetWithSameName = presets.find(
      (preset) =>
        preset.name === presetName &&
        getRnaPresetKey(preset) !==
          getRnaPresetKey({
            id: newPreset.id,
            name: activePreset.nameInList,
          }),
    );
    if (
      presetWithSameName &&
      (!newPreset.id || activePreset.nameInList !== presetName)
    ) {
      dispatch(setUniqueNameError(presetName));
      return;
    }
    const finishSave = (savedPreset: IRnaPreset = presetToSave) => {
      dispatch(setActivePreset(savedPreset));
      if (!isSequenceMode) {
        editor?.events.selectPreset.dispatch(savedPreset);
      }
      scheduleLibraryScroll(() => {
        scrollToSelectedPreset(presetName, savedPreset.id);
      }, 0);
      resetRnaBuilder(dispatch);
    };

    const presetRef = presetToSave.id
      ? setMonomerGroupTemplatePrefix(presetToSave.id)
      : undefined;
    const original = presetRef
      ? editor?.monomersLibraryParsedJson[presetRef]
      : undefined;
    if (
      editor &&
      presetRef &&
      original?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE
    ) {
      const request = ++presetSaveRequest.current;
      const preset = transformRnaPresetToRnaLabeledPreset(presetToSave);
      const components = preset.templates.map(({ $ref }) => ({
        ref: $ref,
        template: editor.monomersLibraryParsedJson[$ref],
      }));
      void SettingsManager.withMonomerLibraryLock(() => {
        const state = getState();
        const rnaBuilder = selectRnaBuilderSlice(state);
        if (
          request !== presetSaveRequest.current ||
          selectEditor(state) !== editor ||
          !rnaBuilder.isEditMode ||
          selectActivePreset(state) !== activePreset ||
          selectActivePresetMonomerGroup(state) !== activePresetMonomerGroup
        ) {
          return;
        }

        const library = editor.monomersLibraryParsedJson;
        if (
          library[presetRef] !== original ||
          components.some(({ ref, template }) => library[ref] !== template)
        ) {
          throw new Error('The original RNA preset has changed.');
        }
        const group = editor.updateWizardRnaPresetFromBuilder(
          preset,
          rnaBuilder.presetsCustom.map(transformRnaPresetToRnaLabeledPreset),
        );
        const [savedPreset] = getPresets(
          editor.monomersLibrary,
          [
            {
              ...group,
              default: presetToSave.default,
              favorite: presetToSave.favorite,
            },
          ],
          false,
          library,
        );
        finishSave({ ...presetToSave, ...savedPreset });
      }).catch((error: unknown) => {
        if (request !== presetSaveRequest.current) return;
        dispatch(
          openErrorModal(
            error instanceof Error ? error.message : String(error),
          ),
        );
      });
    } else {
      dispatch(savePreset(presetToSave));
      finishSave();
    }
  };

  const onCancel = useCallback(() => {
    presetSaveRequest.current += 1;
    if (isSequenceEditInRNABuilderMode) {
      // Keep the canvas selection in place when cancelling modification.
      resetRnaBuilderAfterSequenceUpdate(dispatch, editor, false);
    } else if (presetBeforeDuplicate) {
      // Discard the unsaved copy and bring back the preset it was made from;
      // the newPreset/phosphate effect follows the active preset
      dispatch(setActivePreset(presetBeforeDuplicate));
      resetRnaBuilder(dispatch);
    } else if (isActivePresetEmpty && presets.length > 0) {
      resetRnaBuilder(dispatch);
      dispatch(setActivePreset(presets[0]));
    } else {
      setNewPreset(activePreset);
      setSelectedPhosphatePosition(
        activePreset?.connections?.length
          ? getRnaPresetPhosphatePosition(activePreset)
          : undefined,
      );
      resetRnaBuilder(dispatch);
    }
  }, [
    activePreset,
    dispatch,
    editor,
    isActivePresetEmpty,
    isSequenceEditInRNABuilderMode,
    presetBeforeDuplicate,
    presets,
  ]);

  const turnOnEditMode = () => {
    dispatch(setIsEditMode(true));
  };

  const getMonomerName = (groupName: string) => {
    if (
      activePresetMonomerGroup &&
      activePresetMonomerGroup.groupName === groupName
    ) {
      return activePresetMonomerGroup.groupItem.label;
    }
    const result =
      selectCurrentMonomerGroup(newPreset, groupName)?.label ??
      selectCurrentMonomerGroup(newPreset, groupName)?.props.MonomerName;
    return result || undefined;
  };

  const getMonomersName = (groupName: string) => {
    return sequenceSelectionGroupNames?.[groupName];
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
        event.preventDefault();
        event.stopPropagation();
        // Prevent the global "exit" hotkey listener (registered separately on
        // document) from clearing the selection after cancel.
        event.nativeEvent.stopImmediatePropagation();
      } else if (event.key === 'Enter') {
        if (isSequenceEditInRNABuilderMode) {
          onUpdateSequence();
        } else {
          editor?.events.startNewSequence.dispatch({});
        }
        event.preventDefault();
        event.stopPropagation();
      }
    };
    editor?.events.keyDown.add(handleKeyDown);
    return () => {
      editor?.events.keyDown.remove(handleKeyDown);
    };
  }, [editor, isSequenceEditInRNABuilderMode, onCancel, onUpdateSequence]);

  useEffect(() => {
    if (!isSequenceEditInRNABuilderMode) return;

    const handleCancel = () => onCancel();
    editor?.events.cancelSequenceEditInRNABuilderMode.add(handleCancel);
    return () => {
      editor?.events.cancelSequenceEditInRNABuilderMode.remove(handleCancel);
    };
  }, [editor, isSequenceEditInRNABuilderMode, onCancel]);

  let mainButton: JSX.Element;
  const isSaveButtonDisabled =
    !isRnaPresetReadyToSave(newPreset) || saveButtonDisabledByPhosphatePosition;

  if (isActivePresetEmpty && !isSequenceEditInRNABuilderMode) {
    mainButton = (
      <Tooltip title={saveButtonDisabledTooltip}>
        <StyledButton
          disabled={isSaveButtonDisabled}
          primary
          data-testid="add-to-presets-btn"
          onClick={onSave}
        >
          {t('monomerLibrary.addToPresets')}
        </StyledButton>
      </Tooltip>
    );
  } else if (isEditMode) {
    mainButton = (
      <Tooltip title={saveButtonDisabledTooltip}>
        <StyledButton
          primary
          disabled={
            isSequenceEditInRNABuilderMode
              ? !isSequenceSelectionUpdated
              : isSaveButtonDisabled
          }
          data-testid="save-btn"
          onClick={isSequenceEditInRNABuilderMode ? onUpdateSequence : onSave}
        >
          {isSequenceEditInRNABuilderMode
            ? t('monomerLibrary.update')
            : t('common:button.save')}
        </StyledButton>
      </Tooltip>
    );
  } else {
    mainButton = (
      <StyledButton
        data-testid="edit-btn"
        onClick={turnOnEditMode}
        disabled={activePreset.default}
      >
        {t('monomerLibrary.edit')}
      </StyledButton>
    );
  }

  const isCompactView = useIsCompactView();

  return (
    <RnaEditorExpandedContainer
      data-testid="rna-editor-expanded"
      className={clsx(
        isSequenceEditInRNABuilderMode &&
          'rna-editor-expanded--sequence-edit-mode',
      )}
    >
      {isCompactView ? (
        <CompactViewName
          value={
            isSequenceEditInRNABuilderMode
              ? displayedSequenceSelectionName
              : newPreset?.name
          }
          placeholder={t('monomerLibrary.nameYourStructure')}
          data-testid="name-your-structure-editbox"
          disabled={isSequenceEditInRNABuilderMode}
          onClick={() => selectGroup(RnaBuilderPresetsItem.Presets)}
          onChange={onChangeName}
        />
      ) : (
        <NameContainer
          selected={activeMonomerGroup === RnaBuilderPresetsItem.Presets}
          onClick={() => selectGroup(RnaBuilderPresetsItem.Presets)}
        >
          {isEditMode ? (
            <NameInput
              value={
                isSequenceEditInRNABuilderMode
                  ? displayedSequenceSelectionName
                  : newPreset?.name
              }
              placeholder={t('monomerLibrary.nameYourStructure')}
              data-testid="name-your-structure-editbox"
              disabled={isSequenceEditInRNABuilderMode}
              onChange={onChangeName}
            />
          ) : (
            <PresetName>{newPreset?.name}</PresetName>
          )}
          <NameLine
            selected={activeMonomerGroup === RnaBuilderPresetsItem.Presets}
          />
        </NameContainer>
      )}
      <GroupsContainer compact={isCompactView}>
        {groupsData.map(({ groupName, iconName, testId }) => {
          const isPhosphateGroup = groupName === MonomerGroups.PHOSPHATES;

          return (
            <GroupBlock
              selected={activeMonomerGroup === groupName}
              groupName={groupName}
              key={groupName}
              monomerName={
                isSequenceEditInRNABuilderMode
                  ? getMonomersName(groupName)
                  : getMonomerName(groupName)
              }
              iconName={iconName}
              testid={testId}
              onClick={() => selectGroup(groupName)}
            >
              {isPhosphateGroup
                ? renderPhosphatePositionSelector(phosphatePosition)
                : undefined}
            </GroupBlock>
          );
        })}
      </GroupsContainer>
      <ButtonsContainer>
        {isEditMode ? (
          <StyledButton data-testid="cancel-btn" onClick={onCancel}>
            {t('common:button.cancel')}
          </StyledButton>
        ) : (
          <StyledButton
            data-testid="duplicate-btn"
            disabled={!isRnaPresetReadyToSave(newPreset)}
            onClick={() => onDuplicate(newPreset)}
          >
            {t('monomerLibrary.duplicateAndEdit')}
          </StyledButton>
        )}
        {mainButton}
      </ButtonsContainer>
    </RnaEditorExpandedContainer>
  );
};
