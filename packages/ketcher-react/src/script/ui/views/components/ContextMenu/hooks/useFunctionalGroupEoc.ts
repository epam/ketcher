import { Action, ketcherProvider, setExpandMonomerSGroup } from 'ketcher-core';
import { useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import { highlightFG } from 'src/script/ui/state/functionalGroups';
import type {
  FunctionalGroupsContextMenuProps,
  ItemEventParams,
} from '../contextMenu.types';

type Params = ItemEventParams<FunctionalGroupsContextMenuProps>;

/**
Fullname: useFunctionalGroupExpandOrContract
*/
const useFunctionalGroupEoc = () => {
  const { ketcherId } = useAppContext();
  const dispatch = useDispatch();

  const handler = useCallback(
    ({ props }: Params, shouldExpand: boolean) => {
      const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;
      const molecule = editor.render.ctab;
      const selectedFunctionalGroups = props?.functionalGroups;
      const action = new Action();

      selectedFunctionalGroups?.forEach((functionalGroup) => {
        action.mergeWith(
          setExpandMonomerSGroup(molecule, functionalGroup.relatedSGroupId, {
            expanded: shouldExpand,
          }),
        );
      });

      editor.update(action);
      editor.rotateController.rerender();
      editor.focusCliparea();
      highlightFG(dispatch, { group: null, id: null });
      // The menu took focus when it opened, so return it to the canvas to
      // keep keyboard shortcuts working (#12954)
      editor.focusCliparea();
    },
    [dispatch, ketcherId],
  );

  const hidden = useCallback(({ props }: Params, shouldExpand: boolean) => {
    // If trying to contract, hide the option if any functional group has no name
    if (!shouldExpand) {
      const hasEmptyName = props?.functionalGroups?.some(
        (functionalGroup) =>
          !(
            functionalGroup.name?.trim() ||
            functionalGroup.relatedSGroup?.superatomLabel?.trim()
          ),
      );
      if (hasEmptyName) {
        return true;
      }
    }

    return Boolean(
      props?.functionalGroups?.every((functionalGroup) =>
        shouldExpand ? functionalGroup.isExpanded : !functionalGroup.isExpanded,
      ),
    );
  }, []);

  return [handler, hidden] as const;
};

export default useFunctionalGroupEoc;
