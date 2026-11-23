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

import {
  type Action,
  type Struct,
  type EditorTemplate,
  fromItemsFuse,
  fromPaste,
  fromTemplateOnAtom,
  getHoverToFuse,
  getItemsToFuse,
  notifyItemsToMergeInitializationComplete,
  SGroup,
  Vec2,
  vectorUtils,
  CoordinateTransformation,
} from 'ketcher-core';
import type Editor from '../Editor';
import { dropAndMerge } from './helper/dropAndMerge';
import { getGroupIdsFromItemArrays } from './helper/getGroupIdsFromItems';
import { filterNotInContractedSGroup } from './helper/filterNotInCollapsedSGroup';
import type { Tool } from './Tool';
import { debounce } from 'lodash';
import { dispatchMonomerOrGroupDialog } from './monomerDialog.helpers';
import type { MergeItems } from './template.types';
import type { SelectionMoveDragContext } from './select/select.types';
import TemplateTool from './template';

/**
 * Drag context stored while a single contracted group is dragged onto another group.
 */
type PasteDragContext = SelectionMoveDragContext & {
  angle?: number;
};

type AtomPress = {
  event: PointerEvent;
  canvasAtomId: number;
  pastedAtomId: number;
  templateTool?: TemplateTool;
};

let isMovePreviewCalculationInProgress = false;

const debouncedSetAndHoverMergeItems = debounce(function (
  editor: Editor,
  pasteItems: { atoms: number[]; bonds: number[] },
  pasteToolInstance: PasteTool,
  shouldResetTool = false,
) {
  const mergeItems = getItemsToFuse(editor, pasteItems);
  editor.hover(
    getHoverToFuse(mergeItems),
    shouldResetTool ? pasteToolInstance : undefined,
  );
  pasteToolInstance.setMergeItems(mergeItems);
  notifyItemsToMergeInitializationComplete();
}, 50);

class PasteTool implements Tool {
  private readonly editor: Editor;
  private readonly struct: Struct;
  private action?: Action | null;
  private dragCtx?: PasteDragContext;
  private atomPress?: AtomPress;
  private previewAtomIds: number[] = [];
  private mergeItems?: MergeItems;
  private readonly isSingleContractedGroup: boolean;

  constructor(editor: Editor, struct: Struct) {
    this.editor = editor;
    this.editor.selection(null);
    this.struct = struct;

    this.isSingleContractedGroup =
      struct.isSingleGroup() && !struct.functionalGroups.get(0)?.isExpanded;

    const rnd = this.editor.render;
    const { clientHeight, clientWidth } = rnd.clientArea;
    const clientAreaRect = rnd.clientArea.getBoundingClientRect();
    // Always center the pasted element initially. The mousemove handler will
    // update the position as the user moves the mouse. Using lastEvent here
    // would place the element at the position of a previous mouse event,
    // which could be over an existing element and cause unwanted movement.
    const point = CoordinateTransformation.pageToModel(
      {
        clientX: clientAreaRect.left + clientWidth / 2,
        clientY: clientAreaRect.top + clientHeight / 2,
      },
      rnd,
    );

    const [action, pasteItems] = fromPaste(rnd.ctab, this.struct, point);
    this.action = action;
    this.previewAtomIds = pasteItems.atoms;
    this.editor.update(this.action, true);

    this.editor.update(this.action, true);

    debouncedSetAndHoverMergeItems(this.editor, pasteItems, this, true);
  }

  private get restruct() {
    return this.editor.render.ctab;
  }

  public setMergeItems(mergeItems: MergeItems) {
    this.mergeItems = mergeItems;
  }

  mousedown(event: PointerEvent) {
    if (
      !this.isSingleContractedGroup ||
      SGroup.isSaltOrSolvent(this.struct.sgroups.get(0)?.data.name ?? '')
    ) {
      this.atomPress = this.findAtomPress(event);
      return;
    }

    if (this.action) {
      // remove pasted group from canvas to find closest group correctly
      this.action?.perform(this.restruct);
    }

    const closestGroupItem = this.editor.findItem(event, ['functionalGroups']);
    const closestGroup = closestGroupItem
      ? this.editor.struct().sgroups.get(closestGroupItem.id)
      : undefined;

    // not dropping on a group (tmp, should be removed when dealing with other entities)
    if (
      !closestGroupItem ||
      SGroup.isSaltOrSolvent(closestGroup?.data.name ?? '')
    ) {
      // recreate action and continue as usual
      const [action] = fromPaste(
        this.restruct,
        this.struct,
        CoordinateTransformation.pageToModel(event, this.editor.render),
      );
      this.action = action;
      return;
    }

    // remove action to prevent error when trying to "perform" it again in mousemove
    this.action = null;

    this.dragCtx = {
      xy0: CoordinateTransformation.pageToModel(event, this.editor.render),
      item: closestGroupItem,
    };
  }

  mousemove(event: PointerEvent) {
    if (this.atomPress) {
      this.dragFromAtom(event, this.atomPress);
      return;
    }

    this.mergeItems = null;
    this.editor.hover(null);
    if (isMovePreviewCalculationInProgress) {
      return;
    }
    isMovePreviewCalculationInProgress = true;
    if (this.action) {
      this.action?.perform(this.restruct);
    }

    if (this.dragCtx) {
      // template-like logic for group-on-group actions
      let pos0: Vec2 | null | undefined = null;
      const pos1 = CoordinateTransformation.pageToModel(
        event,
        this.editor.render,
      );

      const hasExtraBond = true;

      const struct = this.editor.struct();
      const targetGroup = struct.sgroups.get(this.dragCtx.item.id);
      const atomId = targetGroup?.getAttachmentAtomId();

      if (atomId !== undefined) {
        const atom = this.editor.struct().atoms.get(atomId);
        pos0 = atom?.pp;
      }

      if (!pos0 || atomId === undefined) {
        // Invariant: dragCtx.item always refers to a functional group with a
        // resolvable attachment atom (validated in mousedown). Reaching here
        // with no position indicates a programming error, not a runtime case.
        throw new Error(
          'PasteTool: attachment atom position is missing for the dragged group',
        );
      }

      // calc angle
      let angle = vectorUtils.calcAngle(pos0, pos1);

      if (!event.ctrlKey) {
        angle = vectorUtils.fracAngle(angle, null);
      }

      const degrees = vectorUtils.degrees(angle);

      // check if anything changed since last time
      if (
        // TODO fix the ignored rule
        // eslint-disable-next-line no-prototype-builtins
        this.dragCtx.hasOwnProperty('angle') &&
        this.dragCtx.angle === degrees
      ) {
        requestAnimationFrame(() => {
          isMovePreviewCalculationInProgress = false;
        });
        return;
      }

      if (this.dragCtx.action) {
        this.dragCtx.action.perform(this.restruct);
      }

      this.dragCtx.angle = degrees;

      const [action] = fromTemplateOnAtom(
        this.restruct,
        prepareTemplateFromSingleGroup(this.struct),
        atomId,
        angle,
        hasExtraBond,
      );

      this.dragCtx.action = action;
      this.editor.update(this.dragCtx.action, true);
    } else {
      // common paste logic
      const [action, pasteItems] = fromPaste(
        this.restruct,
        this.struct,
        CoordinateTransformation.pageToModel(event, this.editor.render),
      );
      this.action = action;
      this.previewAtomIds = pasteItems.atoms;
      this.editor.update(this.action, true);
      const visiblePasteItems = filterNotInContractedSGroup(
        pasteItems,
        this.editor.struct(),
      );

      debouncedSetAndHoverMergeItems(this.editor, visiblePasteItems, this);
    }

    requestAnimationFrame(() => {
      isMovePreviewCalculationInProgress = false;
    });
  }

  mouseup(event?: Event) {
    const templateTool = this.atomPress?.templateTool;
    delete this.atomPress;
    if (templateTool) {
      templateTool.mouseup(event);
      this.editor.tool('select');
      return;
    }

    const idsOfItemsMerged = this.mergeItems
      ? {
          ...(this.mergeItems.atoms && {
            atoms: [...this.mergeItems.atoms.values()],
          }),
          ...(this.mergeItems.bonds && {
            bonds: [...this.mergeItems.bonds.values()],
          }),
        }
      : undefined;

    const groupsIdsInvolvedInMerge = getGroupIdsFromItemArrays(
      this.editor.struct(),
      idsOfItemsMerged,
    );

    if (groupsIdsInvolvedInMerge.length > 0) {
      dispatchMonomerOrGroupDialog(this.editor, groupsIdsInvolvedInMerge);
      return;
    }

    if (this.dragCtx) {
      const dragCtx = this.dragCtx;
      delete this.dragCtx;

      dragCtx.action = dragCtx.action
        ? fromItemsFuse(this.restruct, dragCtx.mergeItems).mergeWith(
            dragCtx.action,
          )
        : fromItemsFuse(this.restruct, dragCtx.mergeItems);

      this.editor.hover(null);
      this.editor.update(dragCtx.action);
      this.editor.event.message.dispatch({ info: false });
    } else {
      // need to delete action first, because editor.update calls this.cancel() and thus action revert 🤦‍♂️
      const action = this.action;
      delete this.action;
      if (!this.isSingleContractedGroup || !this.mergeItems) {
        dropAndMerge(this.editor, this.mergeItems, action);
      }
      this.editor.tool('select');
    }
  }

  cancel() {
    const rnd = this.editor.render;
    this.editor.hover(null);

    if (!this.action) {
      return;
    }

    this.action.perform(rnd.ctab); // revert the action
    delete this.action;
    rnd.update();
  }

  mouseleave() {
    this.cancel();
  }

  private findAtomPress(event: PointerEvent): AtomPress | undefined {
    if (!this.mergeItems?.atoms.size || !isPlainMolecule(this.struct)) {
      return undefined;
    }

    const pressPoint = CoordinateTransformation.pageToModel(
      event,
      this.editor.render,
    );
    const canvasStruct = this.editor.struct();
    let closest: AtomPress | undefined;
    let closestDistance = Infinity;

    for (const [previewAtomId, canvasAtomId] of this.mergeItems.atoms) {
      const canvasAtom = canvasStruct.atoms.get(canvasAtomId);
      const pastedAtomId = [...this.struct.atoms.keys()][
        this.previewAtomIds.indexOf(previewAtomId)
      ];
      if (!canvasAtom || pastedAtomId === undefined) {
        continue;
      }
      const distance = Vec2.dist(canvasAtom.pp, pressPoint);
      if (distance < closestDistance) {
        closest = { event, canvasAtomId, pastedAtomId };
        closestDistance = distance;
      }
    }

    return closest;
  }

  private dragFromAtom(event: PointerEvent, atomPress: AtomPress) {
    if (!atomPress.templateTool) {
      const canvasAtom = this.editor.struct().atoms.get(atomPress.canvasAtomId);
      const pointer = CoordinateTransformation.pageToModel(
        event,
        this.editor.render,
      );
      if (!canvasAtom || Vec2.dist(canvasAtom.pp, pointer) <= 1) {
        return;
      }

      this.action?.perform(this.restruct);
      this.action = null;
      this.editor.hover(null);
      const aidMap = new Map<number, number>();
      const template = this.struct.clone(null, null, false, aidMap);
      atomPress.templateTool = new TemplateTool(this.editor, {
        struct: template,
        aid: aidMap.get(atomPress.pastedAtomId),
      });
      void atomPress.templateTool.mousedown(atomPress.event, {
        map: 'atoms',
        id: atomPress.canvasAtomId,
        dist: 0,
      });
    }

    atomPress.templateTool.mousemove(event);
  }

  mouseLeaveClientArea() {
    this.cancel();
  }
}

/**
Adds position and angle info to the molecule, similar to Template tool native behavior
*/
function prepareTemplateFromSingleGroup(molecule: Struct): EditorTemplate {
  const sgroup = molecule.sgroups.get(0);
  const xy0 = new Vec2();

  molecule.atoms.forEach((atom) => {
    xy0.add_(atom.pp);
  });

  const xy0Center = xy0.scaled(1 / (molecule.atoms.size || 1)); // template center
  const aid = sgroup?.getAttachmentAtomId() ?? 0;
  const atom = molecule.atoms.get(aid);

  return {
    aid,
    bid: 0,
    molecule,
    angle0: atom ? vectorUtils.calcAngle(atom.pp, xy0Center) : 0, // center tilt
  };
}

function isPlainMolecule(struct: Struct): boolean {
  return (
    struct.atoms.size > 0 &&
    !struct.isRxn() &&
    struct.attachmentGroups.size === 0 &&
    struct.simpleObjects.size === 0 &&
    struct.texts.size === 0 &&
    struct.images.size === 0 &&
    struct.multitailArrows.size === 0 &&
    ![...struct.sgroups.values()].some((sgroup) =>
      SGroup.isSaltOrSolvent(sgroup.data.name ?? ''),
    ) &&
    ![...struct.atoms.keys()].some((aid) => struct.isAtomFromMacromolecule(aid))
  );
}

export default PasteTool;
