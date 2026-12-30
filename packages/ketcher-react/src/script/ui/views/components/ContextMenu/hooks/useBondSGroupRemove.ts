import {
  FunctionalGroup,
  type ReStruct,
  fromSgroupDeletion,
  ketcherProvider,
  Pile,
} from 'ketcher-core';
import { useCallback, useRef } from 'react';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import type {
  BondsContextMenuProps,
  ItemEventParams,
} from '../contextMenu.types';
import { getBondsSGroupIds } from './bondSGroups';

type Params = ItemEventParams<BondsContextMenuProps>;

const useBondSGroupRemove = () => {
  const { ketcherId } = useAppContext();
  const sGroupsRef = useRef(new Pile<number>());

  const getEditor = useCallback(
    () => ketcherProvider.getKetcher(ketcherId).editor as Editor,
    [ketcherId],
  );

  const handler = useCallback(() => {
    const [sGroupId] = sGroupsRef.current;
    if (sGroupId === undefined) {
      return;
    }

    const editor = getEditor();
    editor.update(fromSgroupDeletion(editor.render.ctab, sGroupId));
    editor.selection(null);
    editor.focusCliparea();
  }, [getEditor]);

  // In react-contexify, `disabled` is executed before `hidden`
  const disabled = useCallback(
    ({ props }: Params) => {
      const bondIds = props?.bondIds ?? [];
      const editor = getEditor();
      sGroupsRef.current = getBondsSGroupIds(editor.render.ctab, bondIds);

      return (
        bondIds.length !== 1 ||
        sGroupsRef.current.size > 1 ||
        editor.isMonomerCreationWizardActive
      );
    },
    [getEditor],
  );

  // Shown when at least one of the bonds is in an S-group this item can remove
  const hidden = useCallback(() => {
    const struct: ReStruct = getEditor().render.ctab;

    return ![...sGroupsRef.current].some((sGroupId) => {
      const sGroup = struct.sgroups.get(sGroupId)?.item;
      return (
        sGroup !== undefined &&
        !sGroup.isSuperatomWithoutLabel &&
        !sGroup.isMonomer &&
        !FunctionalGroup.isFunctionalGroup(sGroup)
      );
    });
  }, [getEditor]);

  return [handler, disabled, hidden] as const;
};

export default useBondSGroupRemove;
