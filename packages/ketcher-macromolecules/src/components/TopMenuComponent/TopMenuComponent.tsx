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

import { Menu } from 'components/menu';
import { useAppDispatch, useAppSelector, useLayoutMode } from 'hooks';
import {
  selectLastSelectedSelectionMenuItem,
  selectEditor,
  selectEditorActiveTool,
  isRnaBuilderSequenceEditMode,
} from 'state/common';
import { modalComponentList } from 'components/modal/modalContainer';
import { openModal, selectIsSettingsPanelOpen } from 'state/modal';
import {
  BaseMonomer,
  EditorHistory,
  ketcherProvider,
  shortcutStr,
} from 'ketcher-core';
import {
  hasOnlyDeoxyriboseSugars,
  hasOnlyRiboseSugars,
  hasUnsplitNucleotide,
  isAntisenseCreationDisabled,
  isAntisenseOptionVisible,
  isCycleExistsForSelectedMonomers,
} from 'components/contextMenu/SelectedMonomersContextMenu/helpers';
import { useEffect, useState } from 'react';
import { IconName } from 'ketcher-react';
import { CalculateMacromoleculePropertiesButton } from 'components/macromoleculeProperties';
import { hotkeysShortcuts } from 'components/ZoomControls/helpers';
import { useTranslation } from 'react-i18next';
import { createMenuItemHandlers, MenuItemName } from './menuItemHandlers';

export function getUndoRedoDisabledState(
  history: EditorHistory | undefined,
  isMenuDisabled: boolean,
) {
  if (isMenuDisabled || !history) {
    return { undo: true, redo: true };
  }

  return {
    undo: history.historyPointer === 0,
    redo: history.historyPointer === history.historyStack.length,
  };
}

export function TopMenuComponent() {
  const { t } = useTranslation('macromolecules');
  const dispatch = useAppDispatch();
  const activeTool = useAppSelector(selectEditorActiveTool);
  const editor = useAppSelector(selectEditor);
  const layoutMode = useLayoutMode();
  const isSequenceEditInRNABuilderMode = useAppSelector(
    isRnaBuilderSequenceEditMode,
  );
  const [selectedEntities, setSelectedEntities] = useState<BaseMonomer[]>([]);
  const [shouldOpenByMenuItemClick, setShouldOpenByMenuItemClick] =
    useState<boolean>(false);
  const [antisenseActiveOption, setAntisenseActiveOption] =
    useState<IconName>();
  const isSettingsPanelOpen = useAppSelector(selectIsSettingsPanelOpen);
  const activeMenuItems = [activeTool];
  const isDisabled = isSequenceEditInRNABuilderMode || isSettingsPanelOpen;
  const lastSelectedSelectionMenuItem = useAppSelector(
    selectLastSelectedSelectionMenuItem,
  );
  const isFlexMode = layoutMode === 'flex-layout-mode';
  const [, setHistoryVersion] = useState(0);

  useEffect(() => {
    const updateHistoryState = () => {
      setHistoryVersion((version) => version + 1);
    };

    const changeEvent =
      editor && ketcherProvider.getKetcher(editor.ketcherId)?.changeEvent;

    editor?.events.modelChange.add(updateHistoryState);
    changeEvent?.add(updateHistoryState);

    return () => {
      editor?.events.modelChange.remove(updateHistoryState);
      changeEvent?.remove(updateHistoryState);
    };
  }, [editor]);

  const history = editor ? EditorHistory.getInstance(editor) : undefined;
  const undoRedoDisabledState = getUndoRedoDisabledState(history, isDisabled);

  const selectedMonomers = selectedEntities.filter(
    (entity) => entity && typeof entity.forEachBond === 'function',
  );

  const isAntisenseDisabled =
    isSettingsPanelOpen ||
    !selectedEntities?.length ||
    !isAntisenseOptionVisible(selectedEntities) ||
    isAntisenseCreationDisabled(selectedEntities);

  const isCyclicStructureFormationDisabled =
    (editor?.drawingEntitiesManager.selectedMicromoleculeEntities.length ?? 0) >
      0 || !isCycleExistsForSelectedMonomers(selectedMonomers);

  useEffect(() => {
    const selectEntitiesHandler = (selectedEntities: BaseMonomer[]) => {
      setSelectedEntities(selectedEntities);
      if (
        selectedEntities.length === 0 ||
        isAntisenseCreationDisabled(selectedEntities)
      ) {
        return;
      }

      setShouldOpenByMenuItemClick(false);
      if (
        !hasUnsplitNucleotide(selectedEntities) &&
        hasOnlyDeoxyriboseSugars(selectedEntities)
      ) {
        setAntisenseActiveOption('antisenseDnaStrand');
      } else if (
        !hasUnsplitNucleotide(selectedEntities) &&
        hasOnlyRiboseSugars(selectedEntities)
      ) {
        setAntisenseActiveOption('antisenseRnaStrand');
      } else {
        setAntisenseActiveOption('antisenseStrand');
        setShouldOpenByMenuItemClick(true);
      }
    };

    editor?.events.selectEntities.add(selectEntitiesHandler);

    return () => {
      editor?.events.selectEntities.remove(selectEntitiesHandler);
    };
  }, [editor]);

  const menuItemHandlers = createMenuItemHandlers({
    editor,
    dispatch,
    lastSelectedSelectionMenuItem,
    isSequenceEditInRNABuilderMode,
  });

  const menuItemChanged = (name) => {
    const modal = Object.hasOwn(modalComponentList, name)
      ? modalComponentList[name]
      : undefined;
    if (modal) {
      dispatch(openModal(name));
      return;
    }

    menuItemHandlers[name as MenuItemName]?.();
  };

  return (
    <Menu
      onItemClick={menuItemChanged}
      activeMenuItems={activeMenuItems}
      isHorizontal={true}
    >
      <Menu.Group isHorizontal={true} divider={true}>
        <Menu.Item
          itemId="clear"
          title={t('topMenu.clearCanvas', { shortcut: hotkeysShortcuts.clear })}
          disabled={isSettingsPanelOpen}
          testId="clear-canvas"
        />
        <Menu.Item
          itemId="open"
          title={t('topMenu.open')}
          disabled={isDisabled}
          testId="open-file-button"
        />
        <Menu.Item
          itemId="save"
          title={t('topMenu.saveAs')}
          disabled={isSettingsPanelOpen}
          testId="save-file-button"
        />
      </Menu.Group>
      <Menu.Group isHorizontal={true} divider={true}>
        <Menu.Submenu
          disabled={isDisabled || !selectedEntities?.length}
          testId="copy-dropdown-button"
          activeItem="copy"
        >
          <Menu.Item
            itemId="copy"
            title={t('topMenu.copy', { shortcut: shortcutStr('Mod+c') })}
            disabled={isDisabled || !selectedEntities?.length}
            testId="macro-copy-button"
          />
          <Menu.Item
            itemId="copy-mol"
            title={t('topMenu.copyAsMol', {
              shortcut: shortcutStr('Mod+Shift+m'),
            })}
            disabled={isDisabled || !selectedEntities?.length}
            testId="macro-copy-mol-button"
          />
          <Menu.Item
            itemId="copy-ket"
            title={t('topMenu.copyAsKet', {
              shortcut: shortcutStr('Mod+Shift+k'),
            })}
            disabled={isDisabled || !selectedEntities?.length}
            testId="macro-copy-ket-button"
          />
          <Menu.Item
            itemId="copy-image"
            title={t('topMenu.copyImage', {
              shortcut: shortcutStr('Mod+Shift+f'),
            })}
            disabled={isDisabled || !selectedEntities?.length}
            testId="macro-copy-image-button"
          />
        </Menu.Submenu>
        <Menu.Item
          itemId="paste"
          title={t('topMenu.paste', { shortcut: shortcutStr('Mod+v') })}
          disabled={isDisabled}
          testId="macro-paste-button"
        />
        <Menu.Item
          itemId="cut"
          title={t('topMenu.cut', { shortcut: shortcutStr('Mod+x') })}
          disabled={isDisabled || !selectedEntities?.length}
          testId="macro-cut-button"
        />
      </Menu.Group>
      <Menu.Group isHorizontal={true} divider={true}>
        <Menu.Item
          itemId="undo"
          title={t('topMenu.undo', { shortcut: hotkeysShortcuts.undo })}
          disabled={undoRedoDisabledState.undo}
          testId="undo"
        />
        <Menu.Item
          itemId="redo"
          title={t('topMenu.redo', { shortcut: hotkeysShortcuts.redo })}
          disabled={undoRedoDisabledState.redo}
          testId="redo"
        />
      </Menu.Group>
      {isFlexMode && (
        <Menu.Group isHorizontal={true} divider={true}>
          <Menu.Item
            itemId={'arrange-ring' as IconName}
            title={t('topMenu.arrangeAsRing', {
              shortcut: hotkeysShortcuts.arrangeRing,
            })}
            disabled={isSettingsPanelOpen || isCyclicStructureFormationDisabled}
            testId="arrange-ring"
          />
        </Menu.Group>
      )}
      <Menu.Group isHorizontal={true}>
        <Menu.Submenu
          disabled={isAntisenseDisabled}
          needOpenByMenuItemClick={shouldOpenByMenuItemClick}
          vertical={true}
          autoSize={true}
          layoutModeButton={true}
          generalTitle={t('topMenu.createAntisenseStrand')}
          testId="Create Antisense Strand"
          activeItem={antisenseActiveOption}
        >
          <Menu.Item
            itemId="antisenseRnaStrand"
            title={t('topMenu.createRnaAntisenseStrand', {
              shortcut: hotkeysShortcuts.createRnaAntisenseStrand,
            })}
            disabled={isAntisenseDisabled}
            testId="antisenseRnaStrand"
            type="button"
          />
          <Menu.Item
            itemId="antisenseDnaStrand"
            title={t('topMenu.createDnaAntisenseStrand', {
              shortcut: hotkeysShortcuts.createDnaAntisenseStrand,
            })}
            disabled={isAntisenseDisabled}
            testId="antisenseDnaStrand"
            type="button"
          />
        </Menu.Submenu>
        <CalculateMacromoleculePropertiesButton />
      </Menu.Group>
    </Menu>
  );
}
