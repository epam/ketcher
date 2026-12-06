import {
  type FunctionalGroup,
  Action,
  AmbiguousMonomer,
  MonomerMicromolecule,
  setExpandMonomerSGroup,
  ketcherProvider,
} from 'ketcher-core';
import { useCallback } from 'react';
import { useAppContext } from 'src/hooks';
import type Editor from 'src/script/editor';
import type {
  ItemEventParams,
  MacromoleculeContextMenuProps,
} from '../contextMenu.types';

type Params = ItemEventParams<MacromoleculeContextMenuProps>;

export const canExpandMonomer = (functionalGroup: FunctionalGroup) => {
  return (
    functionalGroup.relatedSGroup instanceof MonomerMicromolecule &&
    !(functionalGroup.relatedSGroup.monomer instanceof AmbiguousMonomer) &&
    !functionalGroup.relatedSGroup.monomer.monomerItem.props.unresolved
  );
};

const useMonomerExpansionHandlers = () => {
  const { ketcherId } = useAppContext();

  const action = useCallback(
    ({ props }: Params, shouldExpand: boolean) => {
      const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;

      const molecule = editor.render.ctab;
      const selectedFunctionalGroups = props?.functionalGroups;
      const action = new Action();

      selectedFunctionalGroups?.forEach((fg) => {
        if (!canExpandMonomer(fg)) {
          return;
        }

        action.mergeWith(
          setExpandMonomerSGroup(molecule, fg.relatedSGroupId, {
            expanded: shouldExpand,
          }),
        );
      });

      editor.update(action);
      editor.rotateController.rerender();
      // The menu took focus when it opened, so return it to the canvas to
      // keep keyboard shortcuts working (#12954)
      editor.focusCliparea();
    },
    [ketcherId],
  );

  const hidden = useCallback(({ props }: Params, shouldExpand: boolean) => {
    return Boolean(
      props?.functionalGroups?.every((functionalGroup) =>
        shouldExpand ? functionalGroup.isExpanded : !functionalGroup.isExpanded,
      ),
    );
  }, []);

  return [action, hidden] as const;
};

export default useMonomerExpansionHandlers;
