/****************************************************************************
 * Copyright 2022 EPAM Systems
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

import {
  CoordinateTransformation,
  CREATE_MONOMER_TOOL_NAME,
  EditorType,
  FunctionalGroup,
  ketcherProvider,
  KetcherLogger,
  MULTITAIL_ARROW_KEY,
  provideEditorInstance,
} from 'ketcher-core';
import { type FC, type PropsWithChildren, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useContextMenu } from 'react-contexify';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import {
  type ContextMenuProps,
  type RnaPresetMenuState,
  ContextMenuTriggerType,
  CONTEXT_MENU_ID,
} from './contextMenu.types';
import {
  getAttachmentGroupTargetForBondHalf,
  isItemInSelection,
  getMenuPropsForClosestItem,
  getMenuPropsForSelection,
} from './ContextMenuTrigger.utils';
import TemplateTool from 'src/script/editor/tool/template';
import isHidden from '../../../action/isHidden';
import { optionsSelector } from '../../../state/options/selectors';

const ContextMenuTrigger: FC<PropsWithChildren> = ({ children }) => {
  const { ketcherId } = useAppContext();
  const { show } = useContextMenu<ContextMenuProps>();
  const options = useSelector(optionsSelector);
  const menuRequest = useRef(0);

  const getSelectedGroupsInfo = useCallback(() => {
    const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
    const struct = editor.struct();
    const selectedAtomIds = editor.selection()?.atoms;
    // Map and Set can do deduplication
    const selectedFunctionalGroups = new Map<number, FunctionalGroup>();
    const selectedSGroupsIds: Set<number> = new Set();

    selectedAtomIds?.forEach((atomId) => {
      const functionalGroup = FunctionalGroup.findFunctionalGroupByAtom(
        struct.functionalGroups,
        atomId,
        true,
      );

      const relatedSGroup = functionalGroup?.relatedSGroup;

      if (
        functionalGroup !== null &&
        relatedSGroup &&
        !relatedSGroup.isSuperatomWithoutLabel
      ) {
        selectedFunctionalGroups.set(
          functionalGroup.relatedSGroupId,
          functionalGroup,
        );
      }

      const sGroupId = struct.sgroups.find(
        (_, sGroup) =>
          !sGroup.isSuperatomWithoutLabel && sGroup.atoms.includes(atomId),
      );

      if (sGroupId !== null) {
        selectedSGroupsIds.add(sGroupId);
      }
    });

    return {
      selectedFunctionalGroups,
      selectedSGroupsIds,
    };
  }, [ketcherId]);

  const handleDisplay = useCallback<React.MouseEventHandler<HTMLDivElement>>(
    async (event) => {
      event.preventDefault();
      const request = ++menuRequest.current;

      const ketcher = ketcherProvider.getKetcher(ketcherId);
      const editor = ketcher.editor as Editor;

      if (editor.render.options.viewOnlyMode) {
        return;
      }

      const currentTool = editor.tool();
      if (currentTool instanceof TemplateTool) {
        currentTool.cancel();
      }

      // TODO: Consider a better approach to handle context menus for auxiliary UI elements
      const target = event.target as Element;
      if (editor.isMonomerCreationWizardActive) {
        const rLabelElement = target.closest('[data-attachment-point-alias]');
        if (rLabelElement) {
          const attachmentPointName = (
            rLabelElement as HTMLElement | SVGElement
          ).dataset.attachmentPointAlias;
          if (attachmentPointName) {
            const componentKey = (rLabelElement as HTMLElement | SVGElement)
              .dataset.rnaComponent;
            if (
              componentKey === 'sugar' ||
              componentKey === 'base' ||
              componentKey === 'phosphate'
            ) {
              editor.setRnaComponentAttachmentPoints(componentKey);
            }
            show({
              id: CONTEXT_MENU_ID.FOR_ATTACHMENT_POINT_LABEL + ketcherId,
              event,
              props: {
                attachmentPointName,
                ketcherId,
              },
            });
            return;
          }
        }
      }

      const foundItem = editor.findItem(event, null);
      const attachmentGroupTarget = foundItem
        ? getAttachmentGroupTargetForBondHalf(
            editor.struct(),
            foundItem,
            CoordinateTransformation.pageToModel(event, editor.render),
          )
        : null;
      const closestItem = attachmentGroupTarget ?? foundItem;
      if (
        editor.isMonomerCreationWizardActive &&
        closestItem?.map === 'atoms'
      ) {
        editor.setRnaComponentAttachmentPointsForAtom(closestItem.id);
      }
      const selection = editor.selection();
      const { selectedFunctionalGroups, selectedSGroupsIds } =
        getSelectedGroupsInfo();

      let showProps: ContextMenuProps | null = null;
      let triggerType: ContextMenuTriggerType;

      if (!closestItem) {
        const isLeftMouseButtonPressed = event.buttons === 1;
        const isRotationReverted = isLeftMouseButtonPressed;
        if (selection && !isRotationReverted) {
          // if it was a click outside of any item
          editor.selection(null);
        }

        return;
      } else if (attachmentGroupTarget) {
        editor.selection(null);
        triggerType = ContextMenuTriggerType.ClosestItem;
      } else if (!selection) {
        triggerType = ContextMenuTriggerType.ClosestItem;
      } else if (
        isItemInSelection({
          item: closestItem,
          selection,
          selectedFunctionalGroups,
          selectedSGroupsIds,
        })
      ) {
        if (
          selection.bonds ||
          selection.atoms ||
          selection.rgroupAttachmentPoints ||
          selection.attachmentGroups
        ) {
          triggerType = ContextMenuTriggerType.Selection;
        } else {
          const multitailArrows = selection[MULTITAIL_ARROW_KEY];
          if (multitailArrows) {
            triggerType = ContextMenuTriggerType.ClosestItem;
          } else {
            triggerType = ContextMenuTriggerType.None;
          }
        }
      } else {
        // closestItem is outside of selection
        editor.selection(null);
        triggerType = ContextMenuTriggerType.ClosestItem;
      }

      switch (triggerType) {
        case ContextMenuTriggerType.None: {
          return;
        }

        case ContextMenuTriggerType.ClosestItem: {
          showProps = getMenuPropsForClosestItem(
            editor,
            closestItem,
            ketcherId,
          );
          break;
        }

        case ContextMenuTriggerType.Selection: {
          showProps = getMenuPropsForSelection(
            selection,
            selectedFunctionalGroups,
            ketcherId,
            editor,
          );
          break;
        }
      }

      if (showProps) {
        const coreEditor = provideEditorInstance(ketcherId);
        let rnaPresetMenu: RnaPresetMenuState | undefined;
        if (
          coreEditor?.ketcherId === ketcherId &&
          coreEditor._type === EditorType.Micromolecules &&
          !editor.isMonomerCreationWizardActive &&
          !isHidden(options, CREATE_MONOMER_TOOL_NAME) &&
          (showProps.id === CONTEXT_MENU_ID.FOR_SELECTION + ketcherId ||
            showProps.id === CONTEXT_MENU_ID.FOR_MACROMOLECULE + ketcherId)
        ) {
          const trigger = event.currentTarget;
          const originalStruct = editor.struct();
          const originalSelection = editor.selection();
          const isCurrentRequest = () =>
            request === menuRequest.current &&
            trigger.isConnected &&
            provideEditorInstance(ketcherId) === coreEditor &&
            coreEditor._type === EditorType.Micromolecules &&
            editor.struct() === originalStruct &&
            editor.selection() === originalSelection &&
            !editor.isMonomerCreationWizardActive &&
            !editor.render.options.viewOnlyMode;
          try {
            const [helpers] = await Promise.all([
              import('ketcher-macromolecules'),
              coreEditor.ensureDefaultMonomersLibraryLoaded(),
            ]);
            if (!isCurrentRequest()) return;
            const recognition = helpers.getRnaPresetRecognition(
              coreEditor,
              EditorType.Micromolecules,
            );
            if (recognition) {
              rnaPresetMenu = {
                recognition,
                getRequest: (mode) => {
                  if (!isCurrentRequest()) return undefined;
                  return helpers.getRnaPresetCreationWizardRequest(
                    coreEditor,
                    EditorType.Micromolecules,
                    mode,
                    recognition,
                  );
                },
              };
            }
          } catch (error) {
            if (!isCurrentRequest()) return;
            KetcherLogger.error(
              'Unable to load RNA preset menu helpers',
              error,
            );
          }
        }
        show({
          id: showProps.id,
          event,
          props: { ...showProps, ketcherId, rnaPresetMenu },
        });
      }
    },
    [getSelectedGroupsInfo, show, ketcherId, options],
  );

  return (
    <div
      style={{ height: '100%' }}
      onContextMenu={handleDisplay}
      role="application"
    >
      {children}
    </div>
  );
};

export default ContextMenuTrigger;
