import {
  type FunctionalGroup,
  type ReStruct,
  Action,
  type Box2Abs,
  AmbiguousMonomer,
  MonomerMicromolecule,
  SGroup,
  Vec2,
  fromMultipleMove,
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

const GAP_BETWEEN_EXPANDED_STRUCTURES = 1;

/**
 * Expanding only moves structures bonded to a monomer, so unbonded monomers
 * that sat close together overlap once expanded. Moves each overlapping
 * structure down below the ones above it.
 */
const fromExpandedStructuresSeparation = (
  restruct: ReStruct,
  sGroupIds: number[],
) => {
  const action = new Action();
  const struct = restruct.molecule;
  const visitedAtomIds = new Set<number>();
  const structures: { atomIds: number[]; box: Box2Abs }[] = [];
  sGroupIds.forEach((sGroupId) => {
    const sGroup = struct.sgroups.get(sGroupId);
    const startAtomId = sGroup ? SGroup.getAtoms(struct, sGroup)[0] : undefined;
    if (startAtomId === undefined || visitedAtomIds.has(startAtomId)) {
      return;
    }

    const atomIds: number[] = [];
    const queue = [startAtomId];
    visitedAtomIds.add(startAtomId);
    while (queue.length > 0) {
      const atomId = queue.shift() as number;
      atomIds.push(atomId);
      struct.atomGetNeighbors(atomId)?.forEach(({ aid }) => {
        if (!visitedAtomIds.has(aid)) {
          visitedAtomIds.add(aid);
          queue.push(aid);
        }
      });
    }
    structures.push({
      atomIds,
      box: SGroup.getObjBBox(atomIds, struct, true),
    });
  });
  structures.sort((a, b) => a.box.p0.y - b.box.p0.y);

  const placedBoxes: Box2Abs[] = [];
  structures.forEach(({ atomIds, box }) => {
    const shift = placedBoxes
      .filter(
        (placedBox) =>
          box.p0.x < placedBox.p1.x &&
          box.p1.x > placedBox.p0.x &&
          box.p0.y < placedBox.p1.y + GAP_BETWEEN_EXPANDED_STRUCTURES,
      )
      .reduce(
        (maxShift, placedBox) =>
          Math.max(
            maxShift,
            placedBox.p1.y + GAP_BETWEEN_EXPANDED_STRUCTURES - box.p0.y,
          ),
        0,
      );

    if (shift > 0) {
      action.mergeWith(
        fromMultipleMove(restruct, { atoms: atomIds }, new Vec2(0, shift)),
      );
    }
    placedBoxes.push(box.translate(new Vec2(0, shift)));
  });

  return action;
};

const useMonomerExpansionHandlers = () => {
  const { ketcherId } = useAppContext();

  const action = useCallback(
    ({ props }: Params, shouldExpand: boolean) => {
      const editor = ketcherProvider.getKetcher(ketcherId).editor as Editor;

      const molecule = editor.render.ctab;
      const selectedFunctionalGroups = props?.functionalGroups;
      const action = new Action();
      const changedSGroupIds: number[] = [];

      selectedFunctionalGroups?.forEach((fg) => {
        if (!canExpandMonomer(fg)) {
          return;
        }

        action.mergeWith(
          setExpandMonomerSGroup(molecule, fg.relatedSGroupId, {
            expanded: shouldExpand,
          }),
        );
        changedSGroupIds.push(fg.relatedSGroupId);
      });

      if (shouldExpand && changedSGroupIds.length > 1) {
        action.mergeWith(
          fromExpandedStructuresSeparation(molecule, changedSGroupIds),
        );
      }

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
