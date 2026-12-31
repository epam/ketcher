import type { Dispatch } from 'redux';
import {
  fromAtomAddition,
  fromAtomsAttributes,
  fromBondAddition,
  fromBondsAttributes,
  fromFragmentDeletion,
  fromTemplateOnAtom,
  fromTwoMethylsAddition,
  FunctionalGroup,
  Atom,
  Action,
  KetcherLogger,
  bondChangingAction,
  type AtomAttributes,
  type BondAttributes,
} from 'ketcher-core';
import { STRUCT_TYPE } from 'src/constants';
import { openDialog } from './modal';
import { getSelectedAtoms } from '../../editor/tool/select';
import { onAction } from './shared';
import type { Editor } from '../../editor';
import { updateSelectedAtoms } from 'src/script/ui/state/modal/atoms';
import {
  type ElementFormData,
  fromAtom,
  toAtom,
  fromBond,
  toBond,
} from '../data/convert/structconv';
import SGroupTool from '../../editor/tool/sgroup';
import { deleteFunctionalGroups } from '../../editor/tool/helper/deleteFunctionalGroups';
import TemplateTool from '../../editor/tool/template';
import {
  createInternalTemplate,
  fromTemplateFusedToBond,
  getBondFlipSign,
} from '../../editor/tool/template.helpers';
import type { TemplateToolInput } from '../../editor/tool/template.types';
import { dispatchMonomerOrGroupDialog } from '../../editor/tool/monomerDialog.helpers';
import { runDeleteWithAttachmentGroupSplitConfirm } from '../../editor/utils/attachmentGroupSplit';

type TNewAction = {
  tool?: string;
  dialog?: string;
  opts?: unknown;
};

type HandlersProps = {
  hoveredItemId: number;
  newAction: TNewAction;
  editor: Editor;
  dispatch: Dispatch;
};

type ItemHandler = (props: HandlersProps) => void;

type HandleHotkeyOverItemProps = {
  hoveredItem: Record<string, number>;
  newAction: TNewAction;
  editor: Editor;
  dispatch: Dispatch;
};

/** Takes back the ring that the template tool shows where it would go. */
function hideTemplatePreview(editor: Editor) {
  const activeTool = editor.tool();
  if (activeTool instanceof TemplateTool) {
    activeTool.templatePreview?.hideConnectedPreview();
  }
}

export function handleHotkeyOverItem(props: HandleHotkeyOverItemProps) {
  hideTemplatePreview(props.editor);
  if (props.newAction.tool === 'eraser') {
    handleEraser(props);
  } else if (props.newAction.dialog) {
    handleDialog(props);
  } else if (props.newAction.tool) {
    handleTool(props);
  } else {
    handleOtherActions(props);
  }
}

function handleOtherActions({
  dispatch,
  newAction,
}: HandleHotkeyOverItemProps) {
  dispatch(onAction(newAction));
}

function eraseItem({
  editor,
  item,
}: {
  editor: Editor;
  item: Record<string, number[]>;
}) {
  runDeleteWithAttachmentGroupSplitConfirm(
    editor,
    item,
    () => fromFragmentDeletion(editor.render.ctab, item),
    () => editor.hover(null),
  );
}

function handleEraser({
  editor,
  hoveredItem,
  newAction,
  dispatch,
}: HandleHotkeyOverItemProps) {
  const item = mapItemsToArrays(hoveredItem);
  const itemType = Object.keys(hoveredItem)[0];

  if ([STRUCT_TYPE.atoms, STRUCT_TYPE.bonds].includes(itemType)) {
    void (async () => {
      const isFunctionalGroup = await isFunctionalGroupChange(
        { editor, hoveredItemId: item[itemType][0], newAction, dispatch },
        itemType,
      );
      if (isFunctionalGroup) {
        eraseItem({ editor, item });
      }
    })();
  } else {
    eraseItem({ editor, item });
  }
}

function handleDialog({
  hoveredItem,
  newAction,
  editor,
  dispatch,
}: HandleHotkeyOverItemProps) {
  const dialogType = Object.keys(hoveredItem)[0];
  const dialogHandler = getDialogHandler(dialogType);
  const hoveredItemId = hoveredItem[dialogType];

  if (!dialogHandler) {
    return;
  }

  const props: HandlersProps = {
    hoveredItemId,
    newAction,
    editor,
    dispatch,
  };
  dialogHandler(props);
}

function getDialogHandler(itemType: string) {
  const dialogs: Record<string, ItemHandler> = {
    atoms: (props: HandlersProps) => handleAtomPropsDialog(props),
    bonds: (props: HandlersProps) => handleBondPropsDialog(props),
  };

  const dialog = dialogs[itemType];
  return dialog;
}

function handleAtomPropsDialog({
  hoveredItemId,
  newAction,
  editor,
  dispatch,
}: HandlersProps) {
  const selection = editor.selection();
  const restruct = editor.render.ctab;

  if (selection?.atoms?.includes(hoveredItemId)) {
    const atoms = getSelectedAtoms(selection, restruct.molecule);
    const changeAtomPromise = editor.event.elementEdit.dispatch(atoms);

    updateSelectedAtoms({
      atoms: selection.atoms || [],
      editor,
      changeAtomPromise,
    });
  } else {
    const atomFromStruct = restruct.atoms.get(hoveredItemId);
    const convertedAtomForModal = fromAtom(atomFromStruct?.a);

    if (!newAction.dialog) return;
    const dialog = newAction.dialog;

    void (async () => {
      try {
        const res = await openDialog(
          dispatch,
          dialog,
          convertedAtomForModal ?? undefined,
        );
        const updatedAtom = fromAtomsAttributes(
          restruct,
          hoveredItemId,
          toAtom(res as ElementFormData),
          false,
        );

        editor.update(updatedAtom);
      } catch (error) {
        KetcherLogger.error(
          'handleHotkeysOverItem.ts::handleAtomPropsDialog',
          error,
        );
      }
    })();
  }
}

function handleBondPropsDialog({
  hoveredItemId,
  newAction,
  editor,
  dispatch,
}: HandlersProps) {
  const restruct = editor.render.ctab;
  const bondFromStruct = restruct.bonds.get(hoveredItemId);
  const convertedBondForModal = fromBond(bondFromStruct?.b);

  if (!newAction.dialog) return;
  const dialog = newAction.dialog;

  void (async () => {
    try {
      const res = await openDialog(
        dispatch,
        dialog,
        convertedBondForModal ?? undefined,
      );
      const convertedBond = toBond(res as ReturnType<typeof fromBond>);
      if (!convertedBond) return;

      const updatedBond = fromBondsAttributes(
        restruct,
        hoveredItemId,
        convertedBond,
        false,
      );

      editor.update(updatedBond);
    } catch (error) {
      KetcherLogger.error(
        'handleHoutkeysOverItem.ts::handleBondPropsDialog',
        error,
      );
    }
  })();
}

function handleTool({
  hoveredItem,
  newAction,
  editor,
  dispatch,
}: HandleHotkeyOverItemProps) {
  for (const item in hoveredItem) {
    const toolHandler = getToolHandler(item, newAction.tool);
    const isChangeStructureTool = newAction.tool !== 'hand';
    const hoveredItemId = hoveredItem[item];

    if (toolHandler) {
      const props: HandlersProps = {
        hoveredItemId,
        editor,
        newAction,
        dispatch,
      };
      void (async () => {
        const result = await isFunctionalGroupChange(props, item);
        if (!result && isChangeStructureTool) return;
        toolHandler(props);
      })();
    }
  }
}

async function isFunctionalGroupChange(
  props: HandlersProps,
  type: string,
): Promise<boolean> {
  return type === 'sgroups'
    ? true
    : await isChangingFunctionalGroup(props, type);
}

function getToolHandler(itemType: string, toolName = '') {
  const items: Record<string, Record<string, ItemHandler>> = {
    atoms: {
      atom: (props: HandlersProps) => handleAtomTool(props),
      bond: (props: HandlersProps) => handleBondTool(props),
      template: (props: HandlersProps) => handleTemplateOnAtom(props),
      charge: (props: HandlersProps) => handleChargeTool(props),
      rgroupatom: (props: HandlersProps) => handleRGroupAtomTool(props),
      sgroup: ({ editor, hoveredItemId }: HandlersProps) => {
        SGroupTool.sgroupDialog(editor, hoveredItemId);
      },
      hand: ({ dispatch }: HandlersProps) =>
        dispatch(onAction({ tool: 'hand' })),
    },
    bonds: {
      bond: (props: HandlersProps) => handleBondTypeChangeTool(props),
      template: (props: HandlersProps) => handleTemplateOnBond(props),
    },
    sgroups: {
      atom: (props: HandlersProps) => handleSgroupsTool(props),
    },
    _default: {},
  };

  const item = items[itemType];

  return item ? item[toolName] : items._default[toolName];
}

function handleAtomTool({ hoveredItemId, newAction, editor }: HandlersProps) {
  const atomProps = { ...(newAction.opts as Partial<AtomAttributes>) };
  const updatedAtoms = fromAtomsAttributes(
    editor.render.ctab,
    hoveredItemId,
    atomProps,
    true,
  );
  editor.update(updatedAtoms);
}

function handleSgroupsTool({
  hoveredItemId,
  newAction,
  editor,
}: HandlersProps) {
  const atomProps = { ...(newAction.opts as Partial<AtomAttributes>) };
  const action = new Action();
  const ctab = editor.render.ctab;
  const sGroup = ctab.molecule.sgroups.get(hoveredItemId);
  if (sGroup == null) {
    throw new Error(
      `unexpected error, sgroup with id "${hoveredItemId}" is not found`,
    );
  }
  const { atomId: SGroupPositionAtomId } = sGroup.getContractedPosition(
    ctab.molecule,
  );
  deleteFunctionalGroups([hoveredItemId], ctab, action);
  action.mergeWith(
    fromAtomsAttributes(
      editor.render.ctab,
      SGroupPositionAtomId,
      atomProps,
      true,
    ),
  );
  editor.update(action);
}

function handleBondTool({ hoveredItemId, newAction, editor }: HandlersProps) {
  const newBond = fromBondAddition(
    editor.render.ctab,
    newAction.opts as Partial<BondAttributes>,
    hoveredItemId,
    { label: 'C' },
  )[0];
  editor.update(newBond);
}

// A ring hangs on the atom, where a click makes the atom part of it.
function handleTemplateOnAtom({
  hoveredItemId,
  newAction,
  editor,
}: HandlersProps) {
  const [action] = fromTemplateOnAtom(
    editor.render.ctab,
    createInternalTemplate(newAction.opts as TemplateToolInput),
    hoveredItemId,
    null,
    true,
  );
  editor.update(action);
}

function handleTemplateOnBond({
  hoveredItemId,
  newAction,
  editor,
}: HandlersProps) {
  const struct = editor.render.ctab.molecule;
  const bond = struct.bonds.get(hoveredItemId);
  if (!bond) return;

  const template = createInternalTemplate(newAction.opts as TemplateToolInput);
  const shouldFlip = getBondFlipSign(struct, bond) * template.sign > 0;
  editor.update(
    fromTemplateFusedToBond(editor, template, hoveredItemId, shouldFlip),
  );
}

export async function growTwoMethyls(editor: Editor, dispatch: Dispatch) {
  const hoveredItemId = [...editor.render.ctab.atoms].find(
    ([, atom]) => atom.hover,
  )?.[0];
  if (hoveredItemId === undefined) return;

  hideTemplatePreview(editor);
  const props = { hoveredItemId, newAction: {}, editor, dispatch };
  if (await isChangingFunctionalGroup(props, 'atoms')) {
    editor.update(fromTwoMethylsAddition(editor.render.ctab, hoveredItemId));
  }
}

function handleBondTypeChangeTool({
  hoveredItemId,
  newAction,
  editor,
}: HandlersProps) {
  const restruct = editor.render.ctab;
  const bond = restruct.bonds.get(hoveredItemId)?.b;
  if (!bond) return;

  const action = bondChangingAction(restruct, hoveredItemId, bond, {
    ...(newAction.opts as Partial<BondAttributes>),
  });
  editor.update(action);
}

function handleChargeTool({ hoveredItemId, newAction, editor }: HandlersProps) {
  const existingAtom = editor.render.ctab.atoms.get(hoveredItemId)?.a;
  if (!existingAtom) {
    return;
  }

  const updatedAtom = fromAtomsAttributes(
    editor.render.ctab,
    hoveredItemId,
    {
      charge: (existingAtom.charge ?? 0) + (newAction.opts as number),
    },
    null,
  );
  editor.update(updatedAtom);
}

function mapItemsToArrays(
  items: Record<string, number>,
): Record<string, number[]> {
  const mappedItems: Record<string, number[]> = {};
  for (const item in items) {
    mappedItems[item] = [items[item]];
  }
  return mappedItems;
}

async function handleRGroupAtomTool({ hoveredItemId, editor }: HandlersProps) {
  const struct = editor.render.ctab.molecule;
  const atom =
    hoveredItemId || hoveredItemId === 0
      ? struct.atoms.get(hoveredItemId)
      : null;
  const rglabel = atom ? atom.rglabel : 0;
  const label = atom ? atom.label : 'R#';

  try {
    let element = await editor.event.elementEdit.dispatch({
      label: 'R#',
      rglabel,
      fragId: atom ? atom.fragment : null,
    });
    element = { ...Atom.attrlist, ...element };

    if (!hoveredItemId && hoveredItemId !== 0 && element.rglabel) {
      editor.update(fromAtomAddition(editor.render.ctab, null, element));
    } else if (rglabel !== element.rglabel) {
      if (label !== 'R#' && !element.rglabel) {
        element.label = label;
      }

      editor.update(
        fromAtomsAttributes(editor.render.ctab, hoveredItemId, element, false),
      );
    }
  } catch (error) {
    KetcherLogger.error(
      'handleHotkeysOverItem.ts::handleRGroupAtomTool',
      error,
    );
  } // w/o changes
}

function getFunctionalGroupIdByItem(
  editor: Editor,
  hoveredItemId: number,
  type: string,
): number | null {
  const molecule = editor.render.ctab.molecule;
  const functionalGroups = molecule.functionalGroups;

  return type === 'atoms'
    ? FunctionalGroup.findFunctionalGroupByAtom(functionalGroups, hoveredItemId)
    : FunctionalGroup.findFunctionalGroupByBond(
        molecule,
        functionalGroups,
        hoveredItemId,
      );
}

async function isChangingFunctionalGroup(
  { hoveredItemId, editor }: HandlersProps,
  type: string,
) {
  const fgId = getFunctionalGroupIdByItem(editor, hoveredItemId, type);

  if (fgId !== null) {
    dispatchMonomerOrGroupDialog(editor, [fgId]);

    return false;
  }

  return true;
}
