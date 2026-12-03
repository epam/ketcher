import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BaseMonomer, CoreEditor } from 'ketcher-core';
import { MenuItem } from './ContextMenu';
import {
  getMonomerCreationMenuState,
  highlightMonomers,
} from './monomerCreation.helpers';
import {
  getRnaPresetCreationWizardRequest,
  getRnaPresetRecognition,
} from 'helpers/rnaPresetRecognition';

export const useMonomerCreationMenu = (
  editor: CoreEditor | undefined,
  monomers: BaseMonomer[],
  isCompositeSymbol = false,
) => {
  const { t } = useTranslation('components');
  const clearHover = useRef<(() => void) | undefined>(undefined);
  const clearHighlight = () => {
    clearHover.current?.();
    clearHover.current = undefined;
  };
  useEffect(() => () => clearHover.current?.(), []);

  const presetCanvas = editor?.drawingEntitiesManager;
  const presetEditorType = editor?._type;
  const presetRecognition =
    editor && !editor.isMonomerWizardSessionActive
      ? getRnaPresetRecognition(editor)
      : undefined;

  const state = editor
    ? getMonomerCreationMenuState(
        editor.drawingEntitiesManager,
        monomers,
        isCompositeSymbol,
      )
    : undefined;
  const monomerCode = state?.monomer
    ? (state.monomer.monomerItem.props.MonomerCode ??
      state.monomer.monomerItem.label)
    : '';
  const menuItems: MenuItem[] = [
    ...(presetRecognition
      ? presetRecognition.sourcePreset
        ? [
            {
              name: 'edit_preset_instance',
              title: t('contextMenu.editInstanceOfPreset'),
            },
            {
              name: 'edit_all_preset_instances',
              title: t('contextMenu.editAllInstancesOfPreset'),
            },
          ]
        : [
            {
              name: 'create_preset',
              title: t('contextMenu.createPreset'),
            },
          ]
      : []),
    ...(state?.canCreate
      ? [
          {
            name: 'create_monomer',
            title: 'Create monomer',
            separator: !state.showEdit,
          },
        ]
      : []),
    ...(state?.showEdit
      ? [
          {
            name: 'edit_monomer',
            title: 'Edit Monomer',
            disabled: state.editDisabled,
          },
          {
            name: 'edit_all_monomers',
            title: `Edit All ${monomerCode} (${state.matchingMonomers.length})`,
            disabled: state.editAllDisabled,
            separator: true,
            onMouseOver: () => {
              clearHighlight();
              if (!state.editAllDisabled) {
                clearHover.current = highlightMonomers(state.matchingMonomers);
              }
            },
            onMouseOut: clearHighlight,
          },
        ]
      : []),
  ];

  const handleMenuChange = (id?: string) => {
    clearHighlight();
    if (!editor) return false;
    if (
      presetRecognition &&
      (id === 'create_preset' ||
        id === 'edit_preset_instance' ||
        id === 'edit_all_preset_instances')
    ) {
      if (
        editor.drawingEntitiesManager !== presetCanvas ||
        editor._type !== presetEditorType ||
        editor.isMonomerWizardSessionActive
      )
        return true;
      const request = getRnaPresetCreationWizardRequest(
        editor,
        editor._type,
        id === 'create_preset'
          ? 'create'
          : id === 'edit_preset_instance'
            ? 'instance'
            : 'all',
        presetRecognition,
      );
      if (request) editor.events.openMonomerCreationWizard.dispatch(request);
      return true;
    }
    if (!state) return false;
    if (id === 'create_monomer' && state.canCreate) {
      editor.events.openMonomerCreationWizard.dispatch({ mode: 'create' });
      return true;
    }
    if (id === 'edit_monomer' && !state.editDisabled) {
      editor.events.openMonomerCreationWizard.dispatch({
        mode: 'instance',
        monomer: state.monomer,
      });
      return true;
    }
    if (id === 'edit_all_monomers' && !state.editAllDisabled) {
      editor.events.openConfirmationDialog.dispatch({
        title: 'Editing monomers',
        confirmationText: `You are going to edit ${state.matchingMonomers.length} monomers. Are you sure?`,
        onConfirm: () => {
          editor.events.openMonomerCreationWizard.dispatch({
            mode: 'all',
            monomer: state.monomer,
          });
        },
      });
      return true;
    }
    return false;
  };

  return {
    menuItems,
    handleMenuChange,
    onVisibilityChange: (isVisible: boolean) => {
      if (!isVisible) clearHighlight();
    },
  };
};
