import { ItemParams } from 'react-contexify';
import { useTranslation } from 'react-i18next';
import { EditorType, ketcherProvider } from 'ketcher-core';
import { openModal } from 'state/modal';
import { useAppDispatch, useAppSelector } from 'hooks';
import { CONTEXT_MENU_ID } from './types';
import { selectCurrentTabIndex, setSelectedTabIndex } from 'state/library';
import { selectActivePresetForContextMenu } from 'state/rna-builder';
import { createPortal } from 'react-dom';
import { KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR } from 'ketcher-react';
import { isRnaBuilderSequenceEditMode, selectEditor } from 'state/common';
import { ContextMenu } from 'components/contextMenu/ContextMenu';
import { LIBRARY_TAB_INDEX } from '../../constants';
import { getLibraryRnaPresetCreationWizardRequest } from 'helpers/rnaPresetRecognition';

export const RNAContextMenu = () => {
  const { t } = useTranslation('macromoleculesDialogs');
  const RNA_TAB_INDEX = LIBRARY_TAB_INDEX.RNA;
  const dispatch = useAppDispatch();
  const editor = useAppSelector(selectEditor);
  const activePresetForContextMenu = useAppSelector(
    selectActivePresetForContextMenu,
  );
  const selectedTabIndex = useAppSelector(selectCurrentTabIndex);
  const isSequenceEditInRNABuilderMode = useAppSelector(
    isRnaBuilderSequenceEditMode,
  );
  const getCanvas = () =>
    editor?._type === EditorType.Micromolecules
      ? ketcherProvider.getKetcher(editor.ketcherId).editor.struct()
      : editor?.drawingEntitiesManager;
  const originalCanvas = getCanvas();
  const originalEditorType = editor?._type;
  const wizardDisabled =
    !editor ||
    !activePresetForContextMenu ||
    editor.isMonomerWizardSessionActive ||
    !getLibraryRnaPresetCreationWizardRequest(
      editor,
      editor._type,
      'duplicate',
      activePresetForContextMenu,
    );
  const RNAMenus = [
    {
      name: 'duplicateandedit',
      title: t('contextMenu.rnaContextMenu.duplicateAndEdit'),
      disabled: false,
    },
    {
      name: 'edit',
      title: t('contextMenu.rnaContextMenu.edit'),
      separator: true,
      disabled: activePresetForContextMenu?.default,
    },
    {
      name: 'edit_in_wizard',
      title: t('contextMenu.rnaContextMenu.editInWizard'),
      disabled: wizardDisabled,
    },
    {
      name: 'duplicate_and_edit_in_wizard',
      title: t('contextMenu.rnaContextMenu.duplicateAndEditInWizard'),
      disabled: wizardDisabled,
      separator: true,
    },
    {
      name: 'deletepreset',
      title: t('contextMenu.rnaContextMenu.deletePreset'),
      disabled: activePresetForContextMenu?.default,
    },
  ];

  const handleMenuChange = ({ id, props }: ItemParams) => {
    switch (id) {
      case 'edit_in_wizard':
      case 'duplicate_and_edit_in_wizard': {
        if (
          !editor ||
          !activePresetForContextMenu ||
          wizardDisabled ||
          editor._type !== originalEditorType ||
          getCanvas() !== originalCanvas
        )
          break;
        const request = getLibraryRnaPresetCreationWizardRequest(
          editor,
          editor._type,
          id === 'edit_in_wizard' ? 'library' : 'duplicate',
          activePresetForContextMenu,
        );
        if (request) editor.events.openMonomerCreationWizard.dispatch(request);
        break;
      }
      case 'duplicateandedit': {
        props.duplicatePreset(activePresetForContextMenu);
        if (selectedTabIndex !== RNA_TAB_INDEX) {
          dispatch(setSelectedTabIndex(RNA_TAB_INDEX));
        }
        break;
      }
      case 'edit': {
        props.editPreset(activePresetForContextMenu);
        if (selectedTabIndex !== RNA_TAB_INDEX) {
          dispatch(setSelectedTabIndex(RNA_TAB_INDEX));
        }
        break;
      }
      case 'deletepreset': {
        dispatch(openModal('delete'));
        break;
      }
    }
  };

  const ketcherEditorRootElement = document.querySelector(
    KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
  );

  return ketcherEditorRootElement && !isSequenceEditInRNABuilderMode
    ? createPortal(
        <ContextMenu
          id={CONTEXT_MENU_ID.FOR_RNA}
          menuItems={RNAMenus}
          handleMenuChange={handleMenuChange}
        ></ContextMenu>,
        ketcherEditorRootElement,
      )
    : null;
};
