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
  AtomMove,
  AttachmentGroupAttribute,
  BondMove,
  EnhancedFlagMove,
  FragmentAdd,
  FragmentDelete,
  FragmentDeleteStereoAtom,
  FragmentStereoFlag,
  LoopMove,
  RxnArrowMove,
  RxnPlusMove,
  SGroupDataMove,
  SimpleObjectMove,
  TextMove,
  ImageMove,
  MultitailArrowMove,
} from '../operations';
import { Pile } from 'domain/entities/pile';
import { RGroup } from 'domain/entities/rgroup';
import type { SGroup } from 'domain/entities/sgroup';
import { Vec2 } from 'domain/entities/vec2';
import { fromRGroupFragment, fromUpdateIfThen } from './rgroup';

import { Action } from './action';
import { fromAtomsFragmentAttribute } from './atom';
import { getRelatedSGroupsBySelection } from './utilities';
import { IMAGE_KEY, MULTITAIL_ARROW_KEY } from 'domain/constants';

export function fromMultipleMove(restruct, lists, d: Vec2) {
  d = new Vec2(d);

  const action = new Action();
  const struct = restruct.molecule;
  const loops = new Pile<number>();
  const atomsToInvalidate = new Pile<number>();

  if (lists.atoms) {
    const selectedAtomSet = new Set<number>(lists.atoms);
    const selectedSGroupSet = new Set<number>(lists.sgroups ?? []);
    const sgroups = Array.from(struct.sgroups.values()) as SGroup[];
    const selectedContractedSGroups = sgroups.filter(
      (sgroup) =>
        sgroup.isContracted() &&
        selectedSGroupSet.has(sgroup.id) &&
        sgroup.atoms.some((atomId) => selectedAtomSet.has(atomId)),
    );
    const contractedSGroups = sgroups.filter(
      (sgroup) =>
        sgroup.isContracted() &&
        !selectedSGroupSet.has(sgroup.id) &&
        sgroup.atoms.length > 0 &&
        sgroup.atoms.every((atomId) => selectedAtomSet.has(atomId)),
    );
    const contractedSGroupSet = new Set(contractedSGroups);
    const contractedSGroupAtoms = new Set(
      contractedSGroups.flatMap(({ atoms }) => atoms),
    );
    const atomsToMove = lists.atoms.filter(
      (atomId) => !contractedSGroupAtoms.has(atomId),
    );
    const atomSet = new Pile<number>(atomsToMove);
    const bondlist: Array<number> = [];
    const relatedSgroups = getRelatedSGroupsBySelection(struct, lists.atoms);

    restruct.bonds.forEach((bond, bid) => {
      if (atomSet.has(bond.b.begin) && atomSet.has(bond.b.end)) {
        bondlist.push(bid);
        // add all adjacent loops
        // those that are not completely inside the structure will get redrawn anyway
        ['hb1', 'hb2'].forEach((hb) => {
          const loop = struct.halfBonds.get(bond.b[hb]).loop;
          if (loop >= 0) loops.add(loop);
        });
        return;
      }

      if (atomSet.has(bond.b.begin)) {
        atomsToInvalidate.add(bond.b.begin);
        return;
      }

      if (atomSet.has(bond.b.end)) atomsToInvalidate.add(bond.b.end);
    });

    bondlist.forEach((bond) => {
      action.addOp(new BondMove(bond, d));
    });

    loops.forEach((loopId) => {
      const loop = restruct.reloops.get(loopId);
      if (loop?.visel) {
        // hack
        action.addOp(new LoopMove(loopId, d));
      }
    });

    atomsToMove.forEach((aid) => {
      action.addOp(new AtomMove(aid, d, !atomsToInvalidate.has(aid)));
    });

    relatedSgroups.forEach((sgroup) => {
      if (contractedSGroupSet.has(sgroup)) {
        return;
      }
      sgroup?.atoms.forEach((aid) => {
        if (!atomSet.has(aid)) {
          action.addOp(new AtomMove(aid, d, true));
        }
      });
    });

    if (lists.sgroupData?.length === 0) {
      new Set([
        ...relatedSgroups,
        ...contractedSGroups,
        ...selectedContractedSGroups,
      ]).forEach((sg) => {
        const implicitContractedPositionMovesWithAtoms =
          sg.isContracted() && sg.pp === null && !contractedSGroupSet.has(sg);
        if (!implicitContractedPositionMovesWithAtoms) {
          action.addOp(
            new SGroupDataMove(sg.id, d, contractedSGroupSet.has(sg)),
          );
        }
      });
    }
  }

  if (lists.rxnArrows) {
    lists.rxnArrows.forEach((rxnArrow) => {
      action.addOp(new RxnArrowMove(rxnArrow, d, true));
    });
  }

  if (lists.rxnPluses) {
    lists.rxnPluses.forEach((rxnPulse) => {
      action.addOp(new RxnPlusMove(rxnPulse, d, true));
    });
  }

  if (lists.simpleObjects) {
    lists.simpleObjects.forEach((simpleObject) => {
      action.addOp(new SimpleObjectMove(simpleObject, d, true));
    });
  }

  if (lists.sgroupData) {
    lists.sgroupData.forEach((sgData) => {
      action.addOp(new SGroupDataMove(sgData, d));
    });
  }

  if (lists.enhancedFlags) {
    lists.enhancedFlags.forEach((fid) => {
      action.addOp(new EnhancedFlagMove(fid, d));
    });
  }

  if (lists.texts) {
    lists.texts.forEach((text) => {
      action.addOp(new TextMove(text, d, true));
    });
  }

  const images = lists[IMAGE_KEY];
  if (images) {
    images.forEach((image) => {
      action.addOp(new ImageMove(image, d));
    });
  }

  const multitailArrows = lists[MULTITAIL_ARROW_KEY];
  if (multitailArrows) {
    multitailArrows.forEach((multitailArrow) => {
      action.addOp(new MultitailArrowMove(multitailArrow, d));
    });
  }

  return action.perform(restruct);
}

export function fromStereoFlagUpdate(restruct, frid, flag = null) {
  const action = new Action();

  if (!flag) {
    const struct = restruct.molecule;
    const frag = restruct.molecule.frags.get(frid);
    if (frag) {
      frag.stereoAtoms.forEach((aid) => {
        if (struct.atoms.get(aid).stereoLabel === null) {
          action.addOp(new FragmentDeleteStereoAtom(frid, aid));
        }
      });
    }
  }

  action.addOp(new FragmentStereoFlag(frid));
  return action.perform(restruct);
}

/**
@param restruct { ReStruct }
@param aid { number }
@param frid { number }
@param newfrid { number }
@returns { Action }
*/
function processAtom(restruct, aid, frid, newfrid) {
  const struct = restruct.molecule;
  const atomIds = struct
    .findConnectedComponent(aid)
    .filter((id) => struct.atoms.get(id).fragment === frid);
  const atomAction = fromAtomsFragmentAttribute(restruct, atomIds, newfrid);
  const action = new Action();

  struct.attachmentGroups.forEach((group, groupId) => {
    if (group.atomIds.some((id) => atomIds.has(id))) {
      action.addOp(
        new AttachmentGroupAttribute(groupId, 'fragment', newfrid).perform(
          restruct,
        ),
      );
    }
  });

  // fromFragmentSplit reverses these operations so undo restores atoms before
  // the group recalculates its fragment from its members.
  return action.mergeWith(atomAction);
}

/**
Gives each connected component of fragment `frid` its own new fragment,
moving its atoms, attachment groups and R-group membership. Unless `frid`
is -1, the old fragment is then removed from its R-group and deleted.
Called after atoms or bonds are erased, when a fragment may fall apart.
The operations are reversed at the end (see processAtom).
@param restruct { ReStruct }
@param frid { number }
@param rgForRemove
@return { Action }
*/
export function fromFragmentSplit(
  restruct,
  frid,
  rgForRemove: Array<number> = [],
) {
  const action = new Action();
  const rgid = RGroup.findRGroupByFragment(restruct.molecule.rgroups, frid);

  restruct.molecule.atoms.forEach((atom, aid) => {
    if (atom.fragment !== frid) {
      return;
    }

    const newfrid = (
      action.addOp(new FragmentAdd().perform(restruct)) as FragmentAdd
    ).frid;

    action.mergeWith(processAtom(restruct, aid, frid, newfrid));

    if (rgid) action.mergeWith(fromRGroupFragment(restruct, rgid, newfrid));
  });

  if (frid !== -1) {
    action.mergeWith(fromRGroupFragment(restruct, 0, frid));
    action.addOp(new FragmentDelete(frid).perform(restruct));
    action.mergeWith(fromUpdateIfThen(restruct, 0, rgid, rgForRemove));
  }

  action.operations.reverse();
  return action;
}
