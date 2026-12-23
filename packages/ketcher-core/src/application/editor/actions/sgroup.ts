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
  AtomAttribute,
  AtomMove,
  SGroupAddToHierarchy,
  SGroupAtomAdd,
  SGroupAtomRemove,
  SGroupAttribute,
  SGroupCreate,
  SGroupDataMove,
  SGroupDelete,
  SGroupRemoveFromHierarchy,
  AtomDelete,
  BondDelete,
  BondAttribute,
  BondAdd,
  CalcImplicitH,
  FragmentAdd,
} from '../operations';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { Pile } from 'domain/entities/pile';
import { SGroup } from 'domain/entities/sgroup';
import type { SGroupAttachmentPoint } from 'domain/entities/sGroupAttachmentPoint';
import { Vec2 } from 'domain/entities/vec2';
import { type BondAttributes, Bond } from 'domain/entities/bond';
import type { Struct } from 'domain/entities/struct';
import { atomGetAttribute, atomGetDegree, atomGetSGroups } from './utilities';

import { Action } from './action';
import { SgContexts } from 'domain/constants/sgroup';
import { uniq } from 'lodash/fp';
import { fromAtomsAttributes, mergeFragmentsIfNeeded } from './atom';
import {
  SGroupAttachmentPointAdd,
  SGroupAttachmentPointRemove,
} from 'application/editor/operations/sgroup/sgroupAttachmentPoints';
import type Restruct from 'application/render/restruct/restruct';
import { assert } from 'utilities';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { isNumber } from 'lodash';
import { getAttachmentPointStereoBond } from 'domain/helpers/getAttachmentPointStereoBond';
import {
  findAttachmentPointForBond,
  getOppositeStereoForBondEnds,
} from 'domain/helpers/monomerAttachmentPointStereo';

const fromMonomerBondFlipWithNewStereo = (
  struct: Struct,
  bondId: number,
  stereo: number,
) => {
  const bond = struct.bonds.get(bondId);
  if (!bond) {
    return;
  }

  const action = new Action();

  const bondWithStereo = {
    ...bond,
    stereo,
    beginSuperatomAttachmentPointNumber: bond.endSuperatomAttachmentPointNumber,
    endSuperatomAttachmentPointNumber: bond.beginSuperatomAttachmentPointNumber,
  };

  action.addOp(new BondDelete(bondId));
  action.addOp(new BondAdd(bond.end, bond.begin, bondWithStereo));

  return action;
};

export function fromSeveralSgroupAddition(
  restruct: Restruct,
  type,
  atoms,
  attributes,
) {
  const attachmentPoints = [];

  const descriptors = attributes.fieldValue;
  if (typeof descriptors === 'string' || type !== 'DAT') {
    return fromSgroupAddition(
      restruct,
      type,
      atoms,
      attributes,
      restruct.molecule.sgroups.newId(),
      attachmentPoints,
    );
  }

  return descriptors.reduce((acc, fValue) => {
    const localAttributes = { ...attributes };
    localAttributes.fieldValue = fValue;

    return acc.mergeWith(
      fromSgroupAddition(
        restruct,
        type,
        atoms,
        localAttributes,
        restruct.molecule.sgroups.newId(),
        attachmentPoints,
      ),
    );
  }, new Action());
}

export function fromSgroupAttributes(restruct, id, attributes) {
  const action = new Action();

  Object.keys(attributes).forEach((key) => {
    action.addOp(new SGroupAttribute(id, key, attributes[key]));
  });

  return action.perform(restruct);
}

export function setExpandSGroup(
  restruct: Restruct,
  sgid: number,
  attributes: { expanded: boolean },
) {
  const action = new Action();

  Object.keys(attributes).forEach((key) => {
    action.addOp(new SGroupAttribute(sgid, key, attributes[key]));
  });

  const struct = restruct.molecule;

  const sgroup = struct.sgroups.get(sgid);
  assert(sgroup != undefined);
  const atoms = SGroup.getAtoms(struct, sgroup);

  atoms.forEach((aid) => {
    action.mergeWith(
      fromAtomsAttributes(restruct, aid, restruct.atoms.get(aid)?.a, false),
    );
  });

  return action.perform(restruct);
}

export function setExpandMonomerSGroup(
  restruct: Restruct,
  sgid: number,
  attributes: { expanded: boolean },
) {
  const action = new Action();

  const struct = restruct.molecule;

  const sGroup = struct.sgroups.get(sgid);
  assert(
    sGroup !== undefined,
    `setExpandMonomerSGroup: S-group with id ${sgid} was not found`,
  );

  if (attributes.expanded === sGroup.isExpanded()) {
    return action;
  }

  Object.keys(attributes).forEach((key) => {
    action.addOp(new SGroupAttribute(sgid, key, attributes[key]));
  });

  action.mergeWith(
    fromMonomerSGroupExpansionLayout(restruct, sgid, attributes.expanded),
  );

  SGroup.getAtoms(struct, sGroup).forEach((aid) => {
    action.mergeWith(
      fromAtomsAttributes(restruct, aid, restruct.atoms.get(aid)?.a, false),
    );
  });

  return action.perform(restruct);
}

/**
 * Builds, without performing, the operations that keep the drawing consistent
 * when a monomer S-group switches between collapsed and expanded: outside
 * fragments are shifted so they do not overlap the shown or hidden atoms, and
 * stereo on bonds to neighboring monomers is resolved.
 */
function fromMonomerSGroupExpansionLayout(
  restruct: Restruct,
  sgid: number,
  expanded: boolean,
) {
  const action = new Action();

  const struct = restruct.molecule;

  const sGroup = struct.sgroups.get(sgid);
  assert(
    sGroup !== undefined,
    `fromMonomerSGroupExpansionLayout: S-group with id ${sgid} was not found`,
  );

  const sGroupAtoms: Set<number> = new Set(SGroup.getAtoms(struct, sGroup));
  const attachmentPoints = sGroup.getAttachmentPoints();
  const bondsToOutside = struct.bonds.filter((_, bond) => {
    return (
      (sGroupAtoms.has(bond.begin) && !sGroupAtoms.has(bond.end)) ||
      (sGroupAtoms.has(bond.end) && !sGroupAtoms.has(bond.begin))
    );
  });

  const attachmentAtomsFromOutside: number[] = [];
  // Inside counterpart of attachmentAtomsFromOutside, kept index-aligned with it.
  const attachmentAtomsFromInside: number[] = [];

  for (const bond of bondsToOutside.values()) {
    // Exactly one endpoint is inside the group, that is what bondsToOutside means.
    const isBeginInside = sGroupAtoms.has(bond.begin);
    attachmentAtomsFromInside.push(isBeginInside ? bond.begin : bond.end);
    attachmentAtomsFromOutside.push(isBeginInside ? bond.end : bond.begin);
  }

  bondsToOutside.forEach((bondToOutside, bondId) => {
    const atomInsideCurrentMonomer = sGroupAtoms.has(bondToOutside.begin)
      ? bondToOutside.begin
      : bondToOutside.end;
    const atomOutsideCurrentMonomer = sGroupAtoms.has(bondToOutside.begin)
      ? bondToOutside.end
      : bondToOutside.begin;

    const outsideAtomSGroups = struct.atoms.get(atomOutsideCurrentMonomer)?.sgs;
    if (!outsideAtomSGroups || outsideAtomSGroups.size === 0) {
      return;
    }

    for (const otherSGroupId of outsideAtomSGroups.values()) {
      const otherSGroup = struct.sgroups.get(otherSGroupId);
      if (!otherSGroup || otherSGroupId === sgid) {
        continue;
      }

      const otherMonomerIsExpanded = otherSGroup.isExpanded();

      const currentMonomerAP = findAttachmentPointForBond(
        attachmentPoints,
        bondToOutside,
        atomInsideCurrentMonomer,
      );
      if (!currentMonomerAP) {
        continue;
      }

      const otherMonomerAPs = otherSGroup.getAttachmentPoints();
      const otherMonomerAP = findAttachmentPointForBond(
        otherMonomerAPs,
        bondToOutside,
        atomOutsideCurrentMonomer,
      );
      if (!otherMonomerAP) {
        continue;
      }

      const currentMonomerStereo = getAttachmentPointStereoBond(
        sGroup,
        currentMonomerAP,
      );
      const otherMonomerStereo = getAttachmentPointStereoBond(
        otherSGroup,
        otherMonomerAP,
      );

      const hasCurrentStereo =
        currentMonomerStereo !== null &&
        currentMonomerStereo !== Bond.PATTERN.STEREO.NONE;
      const hasOtherStereo =
        otherMonomerStereo !== null &&
        otherMonomerStereo !== Bond.PATTERN.STEREO.NONE;
      const currentMonomerStereoValue =
        currentMonomerStereo ?? Bond.PATTERN.STEREO.NONE;
      const otherMonomerStereoValue =
        otherMonomerStereo ?? Bond.PATTERN.STEREO.NONE;

      const hasEffectiveCurrentStereo = hasCurrentStereo && expanded;
      const hasEffectiveOtherStereo = hasOtherStereo && otherMonomerIsExpanded;

      const setStereoWithNarrowEndAtAtom = (atomId: number, stereo: number) => {
        if (bondToOutside.begin !== atomId) {
          action.mergeWith(
            fromMonomerBondFlipWithNewStereo(struct, bondId, stereo),
          );
        } else {
          action.addOp(new BondAttribute(bondId, 'stereo', stereo));
        }
      };

      if (hasEffectiveCurrentStereo && !hasEffectiveOtherStereo) {
        setStereoWithNarrowEndAtAtom(
          atomInsideCurrentMonomer,
          currentMonomerStereoValue,
        );
      } else if (!hasEffectiveCurrentStereo && hasEffectiveOtherStereo) {
        setStereoWithNarrowEndAtAtom(
          atomOutsideCurrentMonomer,
          otherMonomerStereoValue,
        );
      } else if (hasCurrentStereo || hasOtherStereo) {
        action.addOp(
          new BondAttribute(bondId, 'stereo', Bond.PATTERN.STEREO.NONE),
        );
      } else {
        // Neither attachment point is marked, but a chiral phosphate marks only
        // one of the two attachment points it keeps on the same atom, so the
        // other bond is drawn with the opposite wedge.
        const oppositeStereo = getOppositeStereoForBondEnds(
          {
            sGroup,
            attachmentPoint: currentMonomerAP,
            atomId: atomInsideCurrentMonomer,
          },
          {
            sGroup: otherSGroup,
            attachmentPoint: otherMonomerAP,
            atomId: atomOutsideCurrentMonomer,
          },
        );

        if (oppositeStereo) {
          setStereoWithNarrowEndAtAtom(
            oppositeStereo.atomId,
            oppositeStereo.stereo,
          );
        }
      }
    }
  });

  const sGroupBBox = SGroup.getObjBBox([...sGroupAtoms.values()], struct);
  const sGroupWidth = sGroupBBox.p1.x - sGroupBBox.p0.x;
  const sGroupHeight = sGroupBBox.p1.y - sGroupBBox.p0.y;
  const sGroupCenter = sGroup.isContracted()
    ? sGroup.getContractedPosition(struct).position
    : sGroup.pp;
  /*
   * Where the single label of the contracted group is drawn, in both states --
   * unlike sGroupCenter this does not depend on the current expanded flag.
   * While contracted every bond to outside visually ends here instead of on
   * its attachment atom, so this is the anchor the outside atoms belong to.
   */
  const contractedPosition = sGroup.getContractedPosition(struct).position;

  const visitedAtoms = new Set<number>();
  const visitedSGroups = new Set<number>();

  const atomsToMove = new Map<number, number[]>();
  const sGroupsToMove = new Map<number, number[]>();

  attachmentAtomsFromOutside.forEach((startAtomId, index) => {
    const queue: number[] = [startAtomId];

    while (queue.length > 0) {
      const currentAtomId = queue.shift() as number;

      if (visitedAtoms.has(currentAtomId)) {
        continue;
      }
      visitedAtoms.add(currentAtomId);

      const atomSGroups = restruct.atoms.get(currentAtomId)?.a.sgs;
      const atomInSGroup = atomSGroups && atomSGroups.size > 0;
      if (atomInSGroup) {
        for (const anotherSGroupId of atomSGroups.values()) {
          if (anotherSGroupId === sgid || visitedSGroups.has(anotherSGroupId)) {
            continue;
          }
          visitedSGroups.add(anotherSGroupId);

          const anotherSGroup = struct.sgroups.get(anotherSGroupId);
          if (!anotherSGroup) {
            continue;
          }

          const previousArray = sGroupsToMove.get(index) ?? [];
          sGroupsToMove.set(index, [...previousArray, anotherSGroupId]);
        }
      }

      const atom = struct.atoms.get(currentAtomId);
      if (atom) {
        const previousArray = atomsToMove.get(index) ?? [];
        atomsToMove.set(index, [...previousArray, currentAtomId]);

        atom.neighbors.forEach((halfBondId) => {
          const neighborAtomId = struct?.halfBonds?.get(halfBondId)?.end;
          if (neighborAtomId === undefined || sGroupAtoms.has(neighborAtomId)) {
            return;
          }
          queue.push(neighborAtomId);
        });
      }
    }
  });

  const sameLine = new Set<number>();

  sGroupsToMove.forEach((sGroupIds) => {
    sGroupIds.forEach((sGroupId) => {
      const movableSGroup = struct.sgroups.get(sGroupId);
      if (!movableSGroup) {
        return;
      }

      const movableSGroupCenter = movableSGroup.isContracted()
        ? movableSGroup.getContractedPosition(struct).position
        : movableSGroup?.pp;
      if (!sGroupCenter || !movableSGroupCenter) {
        return;
      }

      const SAME_LINE_THRESHOLD = 0.5;
      const isInOneLine =
        movableSGroupCenter.y < sGroupCenter.y + SAME_LINE_THRESHOLD &&
        movableSGroupCenter.y > sGroupCenter.y - SAME_LINE_THRESHOLD;

      if (isInOneLine) {
        sameLine.add(sGroupId);
        return;
      }

      const WIDE_LINE_THRESHOLD = 2;
      const isInWideLine =
        movableSGroupCenter.y < sGroupCenter.y + WIDE_LINE_THRESHOLD &&
        movableSGroupCenter.y > sGroupCenter.y - WIDE_LINE_THRESHOLD;

      const movableSGroupAtoms: Set<number> = new Set(
        SGroup.getAtoms(struct, movableSGroup),
      );
      const movableSGroupBondsToOutside = struct.bonds.filter((_, bond) => {
        return (
          (movableSGroupAtoms.has(bond.begin) &&
            !movableSGroupAtoms.has(bond.end)) ||
          (movableSGroupAtoms.has(bond.end) &&
            !movableSGroupAtoms.has(bond.begin))
        );
      });

      const hasComplementaryBondToMainLine =
        movableSGroupBondsToOutside.size === 1 &&
        [...sameLine.values()].some((sGroupId) => {
          const mainLineSGroup = struct.sgroups.get(sGroupId);
          if (!mainLineSGroup) {
            return false;
          }

          const mainLineSGroupAtoms: Set<number> = new Set(
            SGroup.getAtoms(struct, mainLineSGroup),
          );
          const bond = [...movableSGroupBondsToOutside.values()][0];
          return (
            mainLineSGroupAtoms.has(bond.begin) ||
            mainLineSGroupAtoms.has(bond.end)
          );
        });

      if (isInWideLine && hasComplementaryBondToMainLine) {
        sameLine.add(sGroupId);
      }
    });
  });

  const largestHeightInLine = [...sameLine.values()].reduce((acc, sGroupId) => {
    const sGroupInLine = restruct.molecule.sgroups.get(sGroupId);
    if (!sGroupInLine) {
      return acc;
    }

    if (sGroupInLine.isContracted()) {
      return acc;
    }

    const sGroupInLineAtoms = SGroup.getAtoms(struct, sGroupInLine);
    const sGroupInLineBBox = SGroup.getObjBBox(
      sGroupInLineAtoms,
      restruct.molecule,
    );
    const sGroupInLineHeight = sGroupInLineBBox.p1.y - sGroupInLineBBox.p0.y;

    return Math.max(acc, sGroupInLineHeight);
  }, 0);
  const baseVerticalOffset =
    largestHeightInLine > sGroupHeight
      ? 0
      : (sGroupHeight - largestHeightInLine) / 2;
  const horizontalOffset = sGroupWidth / 2;

  const handledAtoms = new Set<number>();
  sGroupsToMove.forEach((sGroupIds) => {
    sGroupIds.forEach((sGroupId) => {
      const movableSGroup = restruct.molecule.sgroups.get(sGroupId);
      if (!movableSGroup) {
        return;
      }

      const movableSGroupCenter = movableSGroup.isContracted()
        ? movableSGroup.getContractedPosition(restruct.molecule).position
        : movableSGroup?.pp;
      if (!sGroupCenter || !movableSGroupCenter) {
        return;
      }

      const shouldMoveDown = movableSGroupCenter.y > sGroupCenter.y;
      const shouldMoveUp = movableSGroupCenter.y < sGroupCenter.y;
      const shouldMoveRight = movableSGroupCenter.x > sGroupCenter.x;
      const shouldMoveLeft = movableSGroupCenter.x < sGroupCenter.x;
      const shouldMoveHorizontally = sameLine.has(sGroupId);
      const shouldMoveVertically = !shouldMoveHorizontally;

      let horizontalDirection = 0;
      if (shouldMoveRight) {
        horizontalDirection = 1;
      } else if (shouldMoveLeft) {
        horizontalDirection = -1;
      }

      let verticalDirection = 0;
      if (shouldMoveDown) {
        verticalDirection = 1;
      } else if (shouldMoveUp) {
        verticalDirection = -1;
      }

      const moveVector = new Vec2(
        (shouldMoveHorizontally ? 1 : 0) *
          horizontalDirection *
          horizontalOffset,
        (shouldMoveVertically ? 1 : 0) * verticalDirection * baseVerticalOffset,
      );
      const finalMoveVector = expanded ? moveVector : moveVector.negated();

      const movableSGroupAtoms = SGroup.getAtoms(struct, movableSGroup);
      movableSGroupAtoms.forEach((aid) => {
        action.addOp(new AtomMove(aid, finalMoveVector));
        handledAtoms.add(aid);
      });
      action.addOp(new SGroupDataMove(sGroupId, finalMoveVector));
    });
  });

  atomsToMove.forEach((atomIds, index) => {
    const intactAtoms = atomIds.filter((aid) => !handledAtoms.has(aid));
    if (intactAtoms.length === 0) {
      return;
    }

    const attachmentAtom = struct.atoms.get(attachmentAtomsFromInside[index]);
    // S-groups in this branch were already moved by the lines logic above; the
    // plain atoms left over have to follow them, not the attachment point.
    const shouldFollowMovedSGroups = Boolean(sGroupsToMove.get(index)?.length);

    let moveVector: Vec2;
    if (attachmentAtom && !shouldFollowMovedSGroups) {
      /*
       * Expanding moves the anchor of every bond to outside from the contracted
       * label to the attachment atom, and collapsing moves it back. Shifting
       * the whole outside fragment by that same offset is what keeps its bonds
       * at their original length and angle. Deriving the shift from the group
       * bounding box instead (see below) only approximates this, and gets
       * noticeably wrong once the group is not symmetric around its label.
       */
      moveVector = Vec2.diff(attachmentAtom.pp, contractedPosition);
    } else {
      const subStructBBox = SGroup.getObjBBox(
        intactAtoms,
        restruct.molecule,
        true,
      );
      const subStructCenter = new Vec2(
        subStructBBox.p0.x + (subStructBBox.p1.x - subStructBBox.p0.x) / 2,
        subStructBBox.p0.y + (subStructBBox.p1.y - subStructBBox.p0.y) / 2,
      );
      const sGroupBBoxCenter = new Vec2(
        sGroupBBox.p0.x + (sGroupBBox.p1.x - sGroupBBox.p0.x) / 2,
        sGroupBBox.p0.y + (sGroupBBox.p1.y - sGroupBBox.p0.y) / 2,
      );
      const direction = subStructCenter.sub(sGroupBBoxCenter).normalized();
      moveVector = new Vec2(
        (direction.x * sGroupWidth) / 2,
        (direction.y * sGroupHeight) / 2,
      );
    }

    const finalMoveVector = expanded ? moveVector : moveVector.negated();

    intactAtoms.forEach((atomId) => {
      action.addOp(new AtomMove(atomId, finalMoveVector));
    });
  });

  return action;
}

export function sGroupAttributeAction(id, attributes) {
  const action = new Action();

  Object.keys(attributes).forEach((key) => {
    action.addOp(new SGroupAttribute(id, key, attributes[key]));
  });

  return action;
}

function isHydrogenBondType(bondType?: number) {
  return bondType === Bond.PATTERN.TYPE.HYDROGEN;
}

export function fromSgroupDeletion(
  restruct: Restruct,
  id,
  shouldPerform = true,
) {
  let action = new Action();
  const struct = restruct.molecule;

  const sG = restruct.sgroups.get(id)?.item;
  const atoms = SGroup.getAtoms(struct, sG);
  const atomsSet = new Set(atoms);
  // Hydrogen bonds between monomers are hidden while the grouping exists, so
  // they go away with it. In any other S-group a hydrogen bond is a visible
  // bond drawn by the user and must be kept.
  const isMonomerGrouping = sG instanceof MonomerMicromolecule;
  const outsideConnections: Array<readonly [number, number]> = [];
  atoms.forEach((atomId) => {
    (struct.atomGetNeighbors(atomId) ?? []).forEach(({ aid, bid }) => {
      if (atomsSet.has(aid)) {
        return;
      }
      const bondType = struct.bonds.get(bid)?.type;
      if (!isMonomerGrouping || !isHydrogenBondType(bondType)) {
        outsideConnections.push([atomId, aid] as const);
      }
    });
  });

  const hydrogenBondsToDelete: number[] = [];
  struct.bonds.forEach((bond, bondId) => {
    if (
      isMonomerGrouping &&
      isHydrogenBondType(bond.type) &&
      (atomsSet.has(bond.begin) || atomsSet.has(bond.end))
    ) {
      hydrogenBondsToDelete.push(bondId);
    }
  });
  hydrogenBondsToDelete.forEach((bondId) => {
    action.addOp(new BondDelete(bondId));
  });

  // A collapsed monomer shows only its label, so its neighbors sit next to the
  // label. Once the grouping is gone all its atoms are visible, so move the
  // neighbors the same way "Expand monomer" does to avoid overlaps.
  if (sG instanceof MonomerMicromolecule && !sG.isExpanded()) {
    action.mergeWith(fromMonomerSGroupExpansionLayout(restruct, id, true));
  }

  if (sG?.type === 'SRU') {
    struct.sGroupsRecalcCrossBonds();
    const endsOfOtherPolymers = new Set(
      [...struct.sgroups.values()]
        .filter((sgroup) => sgroup !== sG && sgroup.type === 'SRU')
        .flatMap((sgroup) => sgroup.neiAtoms),
    );

    sG.neiAtoms.forEach((aid) => {
      if (
        atomGetAttribute(restruct, aid, 'label') !== '*' ||
        endsOfOtherPolymers.has(aid)
      ) {
        return;
      }

      action.addOp(new AtomAttribute(aid, 'label', 'C'));
      action.addOp(new CalcImplicitH([aid]));
    });
  }

  let fragmentId;
  const attributes = sG?.getAttrs();

  // cache attachment points before any structural changes
  const cachedAttachmentPoints = sG?.getAttachmentPoints().map((ap) => ({
    atomId: ap.atomId,
    leaveAtomId: ap.leaveAtomId,
    attachmentPointNumber: ap.attachmentPointNumber,
  }));

  action.addOp(new SGroupRemoveFromHierarchy(id));

  // when we delete SGroup, we need to create fragment for its atoms if they do not belong to another fragments
  // because monomers has atoms with fragment = -1
  const isMonomer = atoms.some((atomId) => {
    const atom = struct.atoms.get(atomId);
    return atom && atom.fragment < 0;
  });

  if (isMonomer) {
    fragmentId = struct.frags.newId();
    action.addOp(new FragmentAdd(fragmentId));
  }

  atoms.forEach((atomId) => {
    action.addOp(new SGroupAtomRemove(id, atomId));
    const atom = struct.atoms.get(atomId);
    if (atom && atom.fragment < 0) {
      action.addOp(new AtomAttribute(atomId, 'fragment', fragmentId));
    }
  });

  sG?.getAttachmentPoints().forEach((attachmentPoint) => {
    action.addOp(new SGroupAttachmentPointRemove(id, attachmentPoint));
  });

  action.addOp(new SGroupDelete(id));

  // After SGroup is deleted, resolve leaving groups on plain structure
  if (sG instanceof MonomerMicromolecule) {
    cachedAttachmentPoints?.forEach((attachmentPoint) => {
      const leaveAtomId = attachmentPoint.leaveAtomId;
      const attachmentAtomId = attachmentPoint.atomId;

      if (!isNumber(leaveAtomId) || !isNumber(attachmentAtomId)) {
        return;
      }
      const apNumber = attachmentPoint.attachmentPointNumber;
      // Check whether a real (non-hydrogen) bond occupies this
      // attachment point.  Hydrogen bonds are visual-only indicators
      // and must not count as "occupied" — otherwise the leaving atom
      // would be incorrectly deleted.
      const isOccupied = [...struct.bonds.values()].some(
        ({
          type: bondType,
          begin: bondBegin,
          end: bondEnd,
          beginSuperatomAttachmentPointNumber,
          endSuperatomAttachmentPointNumber,
        }: BondAttributes) => {
          if (isHydrogenBondType(bondType)) return false;
          const isAttached =
            bondBegin === attachmentAtomId || bondEnd === attachmentAtomId;
          if (!isAttached) return false;
          const otherAtomId =
            bondBegin === attachmentAtomId ? bondEnd : bondBegin;
          if (otherAtomId === leaveAtomId) return false;
          if (!atoms.includes(otherAtomId)) {
            const bondApNumber =
              bondBegin === attachmentAtomId
                ? beginSuperatomAttachmentPointNumber
                : endSuperatomAttachmentPointNumber;
            return isNumber(bondApNumber) && isNumber(apNumber)
              ? bondApNumber === apNumber
              : true;
          }
          return false;
        },
      );

      if (isOccupied) {
        struct.bonds.forEach(
          (
            { begin: bondBegin, end: bondEnd }: BondAttributes,
            bondId: number,
          ) => {
            if (bondBegin === leaveAtomId || bondEnd === leaveAtomId) {
              action.addOp(new BondDelete(bondId));
            }
          },
        );
        action.addOp(new AtomDelete(leaveAtomId));
      } else {
        // The leaving atom already has its chemical element from the monomer
        // template. MonomerCaps is only a collapsed display label (e.g. OH),
        // so preserve the atom's label when removing the grouping.
        action.addOp(new AtomAttribute(leaveAtomId, 'rglabel', null));
      }
    });
  }

  action.mergeWith(sGroupAttributeAction(id, attributes));

  // Hydrogens and valence of the group atoms were computed while they were
  // hidden behind the grouping, so recompute them for the plain structure.
  // `atoms` is the S-group's own list, which the removal above empties before
  // this operation runs, so pass a copy.
  action.addOp(new CalcImplicitH([...atoms]));

  if (shouldPerform) {
    action = action.perform(restruct);

    outsideConnections.forEach(([atomId, neighborAtomId]) => {
      mergeFragmentsIfNeeded(action, restruct, atomId, neighborAtomId);
    });
  }

  return action;
}

export function fromSgroupAddition(
  restruct,
  type,
  atoms,
  attributes,
  sgid,
  attachmentPoints,
  pp?,
  expanded?,
  name?,
  oldSgroup?,
  monomer?: BaseMonomer,
) {
  let action = new Action();

  sgid = isNumber(sgid) ? sgid : restruct.molecule.sgroups.newId();

  action.addOp(
    type === 'SUP'
      ? new SGroupCreate(sgid, type, pp, expanded, name, oldSgroup, monomer)
      : new SGroupCreate(sgid, type, pp),
  );

  atoms.forEach((atom) => {
    action.addOp(new SGroupAtomAdd(sgid, atom));
  });

  if (type === 'SUP') {
    attachmentPoints.forEach((attachmentPoint) => {
      action.addOp(new SGroupAttachmentPointAdd(sgid, attachmentPoint));
    });
  }

  action.addOp(
    type === 'DAT'
      ? new SGroupAddToHierarchy(sgid, -1, [])
      : new SGroupAddToHierarchy(sgid),
  );

  action = action.perform(restruct);

  if (type === 'SRU') {
    restruct.molecule.sGroupsRecalcCrossBonds();
    let asteriskAction = new Action();

    restruct.sgroups.get(sgid).item.neiAtoms.forEach((aid) => {
      const plainCarbon = restruct.atoms.get(aid).a.isPlainCarbon();

      if (!plainCarbon || atomGetDegree(restruct, aid) !== 1) {
        return;
      }

      asteriskAction.addOp(new AtomAttribute(aid, 'label', '*'));
      asteriskAction.addOp(new CalcImplicitH([aid]));
    });

    asteriskAction = asteriskAction.perform(restruct);
    asteriskAction.mergeWith(action);
    action = asteriskAction;
  }

  return fromSgroupAttributes(restruct, sgid, attributes).mergeWith(action);
}

export function fromSgroupAction(
  context,
  restruct,
  newSg,
  sourceAtoms,
  selection,
) {
  if (context === SgContexts.Bond) {
    return fromBondAction(restruct, newSg, sourceAtoms, selection);
  }

  const atomsFromBonds = getAtomsFromBonds(restruct.molecule, selection.bonds);
  const newSourceAtoms = uniq([...sourceAtoms, ...atomsFromBonds]);

  if (context === SgContexts.Fragment) {
    return fromGroupAction(restruct, newSg, newSourceAtoms, [
      ...restruct.atoms.keys(),
    ]);
  }

  if (context === SgContexts.Multifragment) {
    return fromMultiFragmentAction(restruct, newSg, newSourceAtoms);
  }

  if (context === SgContexts.Group) {
    return fromGroupAction(restruct, newSg, newSourceAtoms, newSourceAtoms);
  }

  if (context === SgContexts.Atom) {
    return fromAtomAction(restruct, newSg, newSourceAtoms);
  }

  if (SGroup.isQuerySGroup(newSg)) {
    return fromQueryComponentSGroupAction(
      restruct,
      newSg,
      newSourceAtoms as number[],
      [...restruct.atoms.keys()],
    );
  }

  return {
    action: fromSeveralSgroupAddition(
      restruct,
      newSg.type,
      newSourceAtoms,
      newSg.attrs,
    ),
  };
}

function fromAtomAction(restruct, newSg, sourceAtoms) {
  return sourceAtoms.reduce(
    (acc, atom) => {
      acc.action = acc.action.mergeWith(
        fromSeveralSgroupAddition(restruct, newSg.type, [atom], newSg.attrs),
      );
      return acc;
    },
    {
      action: new Action(),
      selection: {
        atoms: sourceAtoms,
        bonds: [],
      },
    },
  );
}

function fromQueryComponentSGroupAction(
  restruct: Restruct,
  newSg: {
    type: string;
    attrs: object;
  },
  sourceAtoms: number[],
  targetAtoms: number[],
) {
  const selection: {
    atoms: number[];
    bonds: number[];
  } = {
    atoms: [],
    bonds: [],
  };

  const allFragments = new Pile(
    sourceAtoms.map((aid) => restruct.atoms.get(aid)?.a.fragment),
  );

  [...allFragments].forEach((fragId) => {
    const atoms = targetAtoms.reduce((result: number[], aid: number) => {
      const atom = restruct.atoms.get(aid)?.a;
      if (fragId === atom?.fragment) result.push(aid);

      return result;
    }, []);

    const bonds = getAtomsBondIds(restruct.molecule, atoms);

    selection.atoms = [...selection.atoms, ...atoms];
    selection.bonds = [...selection.bonds, ...bonds];
  });

  return {
    action: fromSeveralSgroupAddition(
      restruct,
      newSg.type,
      selection.atoms,
      newSg.attrs,
    ),
    selection,
  };
}

function fromGroupAction(restruct, newSg, sourceAtoms, targetAtoms) {
  const allFragments = new Pile<number>(
    sourceAtoms.map((aid) => restruct.atoms.get(aid).a.fragment),
  );

  return [...allFragments].reduce(
    (acc, fragId) => {
      const atoms = targetAtoms.reduce((result, aid) => {
        const atom = restruct.atoms.get(aid).a;
        if (fragId === atom.fragment) result.push(aid);

        return result;
      }, []);

      const bonds = getAtomsBondIds(restruct.molecule, atoms);

      acc.action = acc.action.mergeWith(
        fromSeveralSgroupAddition(restruct, newSg.type, atoms, newSg.attrs),
      );

      acc.selection.atoms = [...acc.selection.atoms, ...atoms];
      acc.selection.bonds = [...acc.selection.bonds, ...bonds];

      return acc;
    },
    {
      action: new Action(),
      selection: {
        atoms: [] as number[],
        bonds: [] as number[],
      },
    },
  );
}

function fromBondAction(restruct, newSg, sourceAtoms, currentSelection) {
  const struct = restruct.molecule;
  let bonds = getAtomsBondIds(struct, sourceAtoms);

  if (currentSelection.bonds)
    bonds = uniq([...bonds, ...currentSelection.bonds]);

  return bonds.reduce<{
    action: Action;
    selection: {
      atoms: number[];
      bonds: number[];
    };
  }>(
    (acc, bondid: number) => {
      const bond = struct.bonds.get(bondid);

      acc.action = acc.action.mergeWith(
        fromSeveralSgroupAddition(
          restruct,
          newSg.type,
          [bond.begin, bond.end],
          newSg.attrs,
        ),
      );

      acc.selection.bonds.push(bondid);

      return acc;
    },
    {
      action: new Action(),
      selection: {
        atoms: sourceAtoms,
        bonds: [],
      },
    },
  );
}

function fromMultiFragmentAction(restruct, newSg, atoms) {
  const bonds = getAtomsBondIds(restruct.molecule, atoms);
  return {
    action: fromSeveralSgroupAddition(restruct, newSg.type, atoms, newSg.attrs),
    selection: {
      atoms,
      bonds,
    },
  };
}

// Add action operation to remove atom from s-group if needed
export function removeAtomFromSgroupIfNeeded(action, restruct, id) {
  const sgroups = atomGetSGroups(restruct, id);

  if (sgroups.length > 0) {
    sgroups.forEach((sid) => {
      action.addOp(new SGroupAtomRemove(sid, id));
    });

    return true;
  }

  return false;
}

// Add action operations to remove whole s-group if needed
export function removeSgroupIfNeeded(action, restruct: Restruct, atoms) {
  const struct = restruct.molecule;
  const sgCounts = new Map();

  atoms.forEach((atomId) => {
    const sgroups = atomGetSGroups(restruct, atomId);

    sgroups.forEach((sid) => {
      sgCounts.set(sid, sgCounts.has(sid) ? sgCounts.get(sid) + 1 : 1);
    });
  });

  sgCounts.forEach((count, sid) => {
    const sGroup = restruct.sgroups.get(sid)?.item;
    const sgAtoms = SGroup.getAtoms(restruct.molecule, sGroup);

    if (sgAtoms.length === count && !sGroup?.isSuperatomWithoutLabel) {
      // delete whole s-group
      const sgroup = struct.sgroups.get(sid) as SGroup;
      action.mergeWith(sGroupAttributeAction(sid, sgroup.getAttrs()));
      action.addOp(new SGroupRemoveFromHierarchy(sid));
      sgroup.getAttachmentPoints().forEach((attachmentPoint) => {
        action.addOp(new SGroupAttachmentPointRemove(sid, attachmentPoint));
      });
      action.addOp(new SGroupDelete(sid));
    }

    if (
      sGroup?.isSuperatomWithoutLabel &&
      sGroup.getAttachmentPoints().length === 0
    ) {
      action.mergeWith(fromSgroupDeletion(restruct, sid, false));
    }
  });
}

function getAtomsBondIds(struct: Struct, atoms: number[]): number[] {
  const atomSet = new Pile(atoms);

  return [...struct.bonds.keys()].filter((bid) => {
    const bond = struct.bonds.get(bid);
    return bond ? atomSet.has(bond.begin) && atomSet.has(bond.end) : false;
  });
}

function getAtomsFromBonds(struct, bonds) {
  bonds = bonds || [];
  return bonds.reduce((acc, bondid) => {
    const bond = struct.bonds.get(bondid);
    acc = [...acc, bond.begin, bond.end];
    return acc;
  }, []);
}

export function fromSgroupAttachmentPointAddition(
  restruct: Restruct,
  sgroupId: number,
  attachmentPoint: SGroupAttachmentPoint,
) {
  let action = new Action();

  action.addOp(new SGroupAttachmentPointAdd(sgroupId, attachmentPoint));
  action = action.perform(restruct);

  return action;
}

export function fromSgroupAttachmentPointRemove(
  restruct: Restruct,
  sgroupId: number,
  atomId: number,
  leaveAtomId?: number,
  shouldPerform = true,
) {
  let action = new Action();
  const struct = restruct.molecule;
  const sgroup = struct.sgroups.get(sgroupId);
  const atomAttachmentPoints = sgroup
    ?.getAttachmentPoints()
    .filter((attachmentPoint) => attachmentPoint.atomId === atomId);
  atomAttachmentPoints?.forEach((attachmentPoint) => {
    if (
      sgroup &&
      (!isNumber(attachmentPoint.leaveAtomId) ||
        attachmentPoint.leaveAtomId === leaveAtomId)
    ) {
      action.addOp(new SGroupAttachmentPointRemove(sgroupId, attachmentPoint));
    }
  });

  if (shouldPerform) {
    action = action.perform(restruct);
  }

  return action;
}
