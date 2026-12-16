import { createPortal } from 'react-dom';
import { contextMenu, type ItemParams } from 'react-contexify';
import { useTranslation } from 'react-i18next';
import { useStore } from 'react-redux';
import { SettingsManager, type MonomerItemType } from 'ketcher-core';
import { KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR } from 'ketcher-react';
import { useAppDispatch, useAppSelector } from 'hooks';
import { selectEditor, setContextMenuActive } from 'state/common';
import { openErrorModal } from 'state/modal';
import { deletePreset, selectRnaBuilderSlice } from 'state/rna-builder';
import { type RootState } from 'state/store';
import { ContextMenu } from 'components/contextMenu/ContextMenu';
import { CONTEXT_MENU_ID } from 'components/contextMenu/types';
import {
  deleteMonomerWithPresets,
  getDeleteConfirmation,
  getReferencingCustomPresets,
  getRevertBlockedByPresetError,
  getRevertConfirmation,
} from './MonomerLibraryContextMenu.utils';

type LibraryMenuProps = { libraryItem?: MonomerItemType };

const hasNewReferences = <T,>(before: T[], after: T[]) =>
  after.some((reference) => !before.includes(reference));

const usageChangedMessage =
  'The monomer’s canvas or preset usage changed. Open the menu and try again.';

export const MonomerLibraryContextMenu = () => {
  const { t } = useTranslation('macromoleculesDialogs');
  const editor = useAppSelector(selectEditor);
  const dispatch = useAppDispatch();
  const { getState } = useStore<RootState>();
  const root = document.querySelector(
    KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
  );
  const editingDisabled = ({ props }: { props?: object }) => {
    const item = (props as LibraryMenuProps | undefined)?.libraryItem;
    return (
      !item || Boolean(item.props.unresolved) || item.struct.atoms.size === 0
    );
  };

  const isDeleteHidden = ({ props }: { props?: object }) => {
    const item = (props as LibraryMenuProps | undefined)?.libraryItem;
    return !item || !editor || !editor.isUserMadeMonomer(item);
  };

  const isRevertToDefaultHidden = ({ props }: { props?: object }) => {
    const item = (props as LibraryMenuProps | undefined)?.libraryItem;
    return !item || !editor || !editor.isEditedDefaultMonomer(item);
  };

  const runLibraryChange = (change: () => void) => {
    void SettingsManager.withMonomerLibraryLock(() => {
      SettingsManager.assertMonomerLibraryJournalCurrent();
      change();
    }).catch((error: unknown) => {
      dispatch(
        openErrorModal(error instanceof Error ? error.message : String(error)),
      );
    });
  };

  const handleMenuChange = ({ id, props }: ItemParams<LibraryMenuProps>) => {
    const libraryItem = props?.libraryItem;
    if (!editor || !libraryItem) {
      return;
    }
    if (id === 'edit' || id === 'duplicateandedit') {
      editor.events.openMonomerCreationWizard.dispatch({
        mode: id === 'edit' ? 'library' : 'duplicate',
        libraryItem,
      });
    } else if (id === 'delete') {
      const { presetsCustom } = selectRnaBuilderSlice(getState());
      const wasOnCanvas = editor.isMonomerPlacedOnCanvas(libraryItem);
      const referencingPresets = editor.getReferencingPresets(libraryItem);
      const referencingCustomPresets = getReferencingCustomPresets(
        libraryItem,
        presetsCustom,
      );
      const deleteMonomer = () =>
        runLibraryChange(() => {
          const currentPresets = editor.getReferencingPresets(libraryItem);
          const { presetsCustom: currentCustomPresets } =
            selectRnaBuilderSlice(getState());
          const currentReferencingCustomPresets = getReferencingCustomPresets(
            libraryItem,
            currentCustomPresets,
          );
          if (
            (!wasOnCanvas && editor.isMonomerPlacedOnCanvas(libraryItem)) ||
            hasNewReferences(referencingPresets, currentPresets) ||
            hasNewReferences(
              referencingCustomPresets,
              currentReferencingCustomPresets,
            )
          ) {
            throw new Error(usageChangedMessage);
          }
          currentReferencingCustomPresets.forEach((preset) =>
            dispatch(deletePreset(preset)),
          );
          deleteMonomerWithPresets(
            editor,
            libraryItem,
            currentPresets,
            currentCustomPresets,
            (preset) => dispatch(deletePreset(preset)),
          );
        });
      const confirmation = getDeleteConfirmation(
        wasOnCanvas,
        referencingPresets.length > 0 || referencingCustomPresets.length > 0,
      );

      if (confirmation) {
        editor.events.openConfirmationDialog.dispatch({
          ...confirmation,
          onConfirm: deleteMonomer,
        });
      } else {
        deleteMonomer();
      }
    } else if (id === 'reverttodefault') {
      const wasOnCanvas = editor.isMonomerPlacedOnCanvas(libraryItem);
      const referencingPresets = editor.getReferencingPresets(libraryItem);
      const hasReferencingPresets = referencingPresets.length > 0;

      if (
        hasReferencingPresets &&
        !editor.canDefaultMonomerSatisfyPresets(libraryItem)
      ) {
        editor.events.openErrorModal.dispatch(getRevertBlockedByPresetError(t));
        return;
      }

      const revertMonomer = () =>
        runLibraryChange(() => {
          const currentPresets = editor.getReferencingPresets(libraryItem);
          if (
            currentPresets.length > 0 &&
            !editor.canDefaultMonomerSatisfyPresets(libraryItem)
          ) {
            editor.events.openErrorModal.dispatch(
              getRevertBlockedByPresetError(t),
            );
            return;
          }
          if (
            (!wasOnCanvas && editor.isMonomerPlacedOnCanvas(libraryItem)) ||
            hasNewReferences(referencingPresets, currentPresets)
          ) {
            throw new Error(usageChangedMessage);
          }
          editor.revertMonomerToDefault(libraryItem);
          contextMenu.hideAll();
          dispatch(setContextMenuActive(false));
        });
      const confirmation = getRevertConfirmation(
        wasOnCanvas,
        hasReferencingPresets,
        t,
      );

      if (confirmation) {
        editor.events.openConfirmationDialog.dispatch({
          ...confirmation,
          onConfirm: revertMonomer,
        });
      } else {
        revertMonomer();
      }
    }
  };

  return root
    ? createPortal(
        <ContextMenu
          id={CONTEXT_MENU_ID.FOR_MONOMER_LIBRARY}
          menuItems={[
            { name: 'edit', title: 'Edit', disabled: editingDisabled },
            {
              name: 'duplicateandedit',
              title: 'Duplicate and Edit',
              disabled: editingDisabled,
            },
            {
              name: 'reverttodefault',
              title: 'Revert to Default...',
              hidden: isRevertToDefaultHidden,
            },
            {
              name: 'delete',
              title: 'Delete',
              itemClassName: 'context_menu-delete-item',
              hidden: isDeleteHidden,
              disabled: ({ props }) => {
                const item = (props as LibraryMenuProps | undefined)
                  ?.libraryItem;
                return (
                  !item || !editor || editor.isMonomerReferencedInLibrary(item)
                );
              },
            },
          ]}
          handleMenuChange={handleMenuChange}
        />,
        root,
      )
    : null;
};
