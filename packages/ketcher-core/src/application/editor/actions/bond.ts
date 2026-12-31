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

import type { AtomAttributes } from 'domain/entities/atom';
import { type BondAttributes, Bond } from 'domain/entities/bond';
import { Vec2 } from 'domain/entities/vec2';
import { FunctionalGroup } from 'domain/entities/functionalGroup';
import {
  isBondTypeAllowedForEndpoints,
  isHapticBondWithAttachmentGroup,
} from 'domain/helpers/hapticBond';
import { SGroupAttachmentPoint } from 'domain/entities/sGroupAttachmentPoint';
import type { SGroup } from 'domain/entities/sgroup';
import {
  AtomAdd,
  AtomAttribute,
  BondAdd,
  BondAttribute,
  BondDelete,
  CalcImplicitH,
  FragmentAdd,
  FragmentAddStereoAtom,
  FragmentDeleteStereoAtom,
  FragmentStereoFlag,
} from '../operations';
import { atomForNewBond, atomGetAttribute } from './utilities';
import { mergeFragmentsIfNeeded, mergeSgroups } from './atom';
import { fromAtomMerge } from './atomMerge';
import { fromBondStereoUpdate } from './bondStereo';

import { Action } from './action';
import type { ReSGroup, ReStruct } from '../../render';
import utils from '../shared/utils';
import { fromSgroupAttachmentPointRemove } from './sgroupAttachmentPoint';

export function fromBondAddition(
  reStruct: ReStruct,
  bond: Partial<BondAttributes>,
  begin: number | AtomAttributes,
  end: number | AtomAttributes,
  beginAtomPos?: Vec2,
  endAtomPos?: Vec2,
): [Action, number, number, number] {
  const action = new Action();
  const struct = reStruct.molecule;
  const getFragmentAtomId = (endpointId: number) =>
    struct.atoms.has(endpointId)
      ? endpointId
      : struct.attachmentGroups.get(endpointId)?.atomIds[0];

  const mouseDownNothingAndUpNothing = (
    beginAtomAttribute: AtomAttributes,
    endAtomAttribute: AtomAttributes,
  ) => {
    const newFragmentId = (
      action.addOp(new FragmentAdd().perform(reStruct)) as FragmentAdd
    ).frid as number;

    const newBeginAtomId: number = (
      action.addOp(
        new AtomAdd(
          { ...beginAtomAttribute, fragment: newFragmentId },
          beginAtomPos,
        ).perform(reStruct),
      ) as AtomAdd
    ).data.aid as number;

    const newEndAtomId: number = (
      action.addOp(
        new AtomAdd(
          { ...endAtomAttribute, fragment: newFragmentId },
          endAtomPos,
        ).perform(reStruct),
      ) as AtomAdd
    ).data.aid as number;

    return [newBeginAtomId, newEndAtomId] as const;
  };

  const mouseDownNothingAndUpAtom = (
    beginAtomAttribute: AtomAttributes,
    endAtomId: number,
  ) => {
    const fragmentAtomId = getFragmentAtomId(endAtomId);
    const fragmentId =
      fragmentAtomId === undefined
        ? -1
        : atomGetAttribute(reStruct, fragmentAtomId, 'fragment');

    const newBeginAtomId: number = (
      action.addOp(
        new AtomAdd(
          { ...beginAtomAttribute, fragment: fragmentId as number },
          beginAtomPos,
        ).perform(reStruct),
      ) as AtomAdd
    ).data.aid as number;

    const endAtom = struct.atoms.get(endAtomId);
    if (
      endAtom &&
      !FunctionalGroup.isAtomInContractedFunctionalGroup(
        endAtom,
        struct.sgroups,
        struct.functionalGroups,
      )
    ) {
      mergeSgroups(action, reStruct, [newBeginAtomId], endAtomId);
    }
    return [newBeginAtomId, endAtomId] as const;
  };

  const mouseDownAtomAndUpNothing = (
    beginAtomId: number,
    endAtomAttribute: AtomAttributes,
  ) => {
    const fragmentAtomId = getFragmentAtomId(beginAtomId);
    const fragmentId =
      fragmentAtomId === undefined
        ? -1
        : atomGetAttribute(reStruct, fragmentAtomId, 'fragment');

    const newEndAtomId: number = (
      action.addOp(
        new AtomAdd(
          {
            ...endAtomAttribute,
            fragment: fragmentId as number,
          },
          endAtomPos ?? atomForNewBond(reStruct, begin, bond).pos,
        ).perform(reStruct),
      ) as AtomAdd
    ).data.aid as number;

    const beginAtom = struct.atoms.get(beginAtomId);
    if (
      beginAtom &&
      !FunctionalGroup.isAtomInContractedFunctionalGroup(
        beginAtom,
        struct.sgroups,
        struct.functionalGroups,
      )
    ) {
      mergeSgroups(action, reStruct, [newEndAtomId], beginAtomId);
    }

    return [beginAtomId, newEndAtomId] as const;
  };

  let beginAtomId: number, endAtomId: number;

  const isStartOnAtom = typeof begin === 'number';
  const isEndOnAtom = typeof end === 'number';

  if (!isStartOnAtom && !isEndOnAtom) {
    [beginAtomId, endAtomId] = mouseDownNothingAndUpNothing(begin, end);
  } else if (!isStartOnAtom && isEndOnAtom) {
    [beginAtomId, endAtomId] = mouseDownNothingAndUpAtom(begin, end);
  } else if (isStartOnAtom && !isEndOnAtom) {
    [beginAtomId, endAtomId] = mouseDownAtomAndUpNothing(begin, end);
  } else {
    [beginAtomId, endAtomId] = [begin as number, end as number];

    if (reStruct.sgroups && reStruct.sgroups.size > 0) {
      reStruct.sgroups.forEach((sgroup) => {
        if (sgroup.item?.type && sgroup.item?.type === 'SUP') {
          addAttachmentPointToSuperatom(sgroup, beginAtomId, endAtomId);
        }
      });
    }
  }

  const newBondId = (
    action.addOp(
      new BondAdd(beginAtomId, endAtomId, bond).perform(reStruct),
    ) as BondAdd
  ).data.bid as number;
  const newBond = struct.bonds.get(newBondId);
  if (newBond) {
    const atomIds = [newBond.begin, newBond.end].filter((id) =>
      struct.atoms.has(id),
    );
    if (atomIds.length > 0) {
      action.addOp(new CalcImplicitH(atomIds).perform(reStruct));
    }
    if (atomIds.length === 2) {
      action.mergeWith(fromBondStereoUpdate(reStruct, newBond));
    }
  }

  action.operations.reverse();

  const beginFragmentAtomId = getFragmentAtomId(beginAtomId);
  const endFragmentAtomId = getFragmentAtomId(endAtomId);
  const mergedFragmentId =
    beginFragmentAtomId === undefined || endFragmentAtomId === undefined
      ? undefined
      : mergeFragmentsIfNeeded(
          action,
          reStruct,
          beginFragmentAtomId,
          endFragmentAtomId,
        );
  if (struct.frags.get(mergedFragmentId || 0)?.stereoAtoms && !bond.stereo) {
    action.addOp(
      new FragmentStereoFlag(mergedFragmentId || 0).perform(reStruct),
    );
  }

  return [action, beginAtomId, endAtomId, newBondId];
}

export function fromBondsAttributes(
  restruct: ReStruct,
  ids: Array<number> | number,
  attributes: Partial<Bond>,
  shouldReset?: boolean,
): Action {
  const struct = restruct.molecule;
  const action = new Action();
  const bids = Array.isArray(ids) ? ids : [ids];

  bids.forEach((bid) => {
    const bond = struct.bonds.get(bid);
    if (!bond) {
      return;
    }

    let resultingType: number | undefined;
    if ('type' in attributes) {
      resultingType = attributes.type;
    } else if (shouldReset) {
      resultingType = Bond.attrGetDefault('type');
    } else {
      resultingType = bond.type;
    }
    if (
      typeof resultingType === 'number' &&
      !isBondTypeAllowedForEndpoints(struct, bond, resultingType)
    ) {
      return;
    }

    let shouldRecalculateImplicitH = false;
    let shouldUpdateStereo = false;

    Object.keys(Bond.attrlist).forEach((key) => {
      const hasAttribute = Object.hasOwn(attributes, key);
      if (!hasAttribute && !shouldReset) return;

      const value = hasAttribute ? attributes[key] : Bond.attrGetDefault(key);

      action.addOp(
        new BondAttribute(
          bid,
          key as keyof typeof Bond.attrlist,
          value,
        ).perform(restruct),
      );
      if (key === 'type') {
        shouldRecalculateImplicitH = true;
      }
      if (key !== 'stereo' || !hasAttribute) {
        return;
      }

      shouldRecalculateImplicitH = true;
      shouldUpdateStereo = true;
    });

    if (shouldRecalculateImplicitH) {
      action.addOp(new CalcImplicitH([bond.begin, bond.end]).perform(restruct));
    }
    if (shouldUpdateStereo) {
      action.mergeWith(fromBondStereoUpdate(restruct, bond));
    }
  });

  return action;
}

export function fromBondsMerge(
  restruct: ReStruct,
  mergeMap: Map<number, number>,
): Action {
  const struct = restruct.molecule;

  const atomPairs = new Map();
  let action = new Action();

  mergeMap.forEach((destinationId, sourceId) => {
    const bond = struct.bonds.get(sourceId);
    const bondCI = struct.bonds.get(destinationId);
    if (!bond || !bondCI) return;
    if (
      isHapticBondWithAttachmentGroup(struct, bond) ||
      isHapticBondWithAttachmentGroup(struct, bondCI)
    ) {
      return;
    }
    const params = utils.mergeBondsParams(struct, bond, struct, bondCI);
    if (!params?.merged) return;
    atomPairs.set(bond.begin, params.cross ? bondCI.end : bondCI.begin);
    atomPairs.set(bond.end, params.cross ? bondCI.begin : bondCI.end);
  });

  // Shared vertex atoms fused earlier in this batch may already be deleted;
  // resolve through prior merges to the atom that actually survived. Can't
  // cycle: fromAtomMerge always deletes src and keeps dst, so a resolved id
  // is never re-inserted as a key once it has appeared as a value below.
  const survivingAtomId = new Map<number, number>();
  const resolveAtomId = (atomId: number): number => {
    let resolved = atomId;
    let next = survivingAtomId.get(resolved);
    while (next !== undefined) {
      resolved = next;
      next = survivingAtomId.get(resolved);
    }
    return resolved;
  };

  atomPairs.forEach((destination, source) => {
    const resolvedSource = resolveAtomId(source);
    const resolvedDestination = resolveAtomId(destination);

    if (
      resolvedSource === resolvedDestination ||
      !struct.atoms.has(resolvedSource) ||
      !struct.atoms.has(resolvedDestination)
    ) {
      return;
    }

    action = fromAtomMerge(
      restruct,
      resolvedSource,
      resolvedDestination,
    ).mergeWith(action);
    survivingAtomId.set(resolvedSource, resolvedDestination);
  });

  return action;
}

export function fromBondFlipping(restruct: ReStruct, id: number): Action {
  const bond = restruct.molecule.bonds.get(id);

  const action = new Action();
  action.addOp(new BondDelete(id).perform(restruct));

  if (!bond) {
    return action;
  }

  const bondAddOp = new BondAdd(bond.end, bond.begin, bond);
  action.addOp(bondAddOp.perform(restruct));

  if (bond.stereo && bond.stereo !== Bond.PATTERN.STEREO.NONE) {
    action.mergeWith(fromFlippedBondStereo(restruct, bond, bondAddOp.data.bid));
  }

  return action;
}

/**
 * Keeps the stereo configuration of a stereo bond whose direction was flipped.
 * If the old begin atom was a stereo atom, its stereo label and parity move to
 * the old end atom, which is the new begin. Otherwise the stereo of the new
 * bond is recalculated.
 */
function fromFlippedBondStereo(
  restruct: ReStruct,
  oldBond: Bond,
  newBondId: number | null,
): Action {
  const struct = restruct.molecule;
  const action = new Action();
  const oldBeginId = oldBond.begin;
  const oldEndId = oldBond.end;
  const oldBeginAtom = struct.atoms.get(oldBeginId);
  const frid = oldBeginAtom?.fragment;

  if (frid === undefined) {
    return action;
  }

  const isOldBeginStereoAtom =
    struct.frags.get(frid)?.stereoAtoms.includes(oldBeginId) ?? false;

  if (!isOldBeginStereoAtom) {
    const newBond =
      newBondId === null ? undefined : struct.bonds.get(newBondId);
    return newBond ? fromBondStereoUpdate(restruct, newBond) : action;
  }

  const stereoLabel = oldBeginAtom?.stereoLabel ?? null;
  const stereoParity = oldBeginAtom?.stereoParity ?? 0;
  action.addOp(
    new AtomAttribute(oldBeginId, 'stereoLabel', null).perform(restruct),
  );
  action.addOp(
    new AtomAttribute(oldBeginId, 'stereoParity', 0).perform(restruct),
  );
  action.addOp(
    new FragmentDeleteStereoAtom(frid, oldBeginId).perform(restruct),
  );
  action.addOp(
    new AtomAttribute(oldEndId, 'stereoLabel', stereoLabel).perform(restruct),
  );
  action.addOp(
    new AtomAttribute(oldEndId, 'stereoParity', stereoParity).perform(restruct),
  );
  action.addOp(new FragmentAddStereoAtom(frid, oldEndId).perform(restruct));

  return action;
}

const plainBondTypes = [
  Bond.PATTERN.TYPE.SINGLE,
  Bond.PATTERN.TYPE.DOUBLE,
  Bond.PATTERN.TYPE.TRIPLE,
];

/**
 * A stereo (wedge/hash) or dative bond is chosen again with its own type:
 * the request is to reverse its direction
 */
export function isBondFlipRequested(
  bond: Bond,
  bondProps: Partial<BondAttributes>,
): boolean {
  return (
    ((bondProps.stereo !== Bond.PATTERN.STEREO.NONE &&
      bondProps.type === Bond.PATTERN.TYPE.SINGLE) ||
      bond.type === Bond.PATTERN.TYPE.DATIVE) &&
    bond.type === bondProps.type &&
    bond.stereo === bondProps.stereo
  );
}

export function bondChangingAction(
  restruct: ReStruct,
  itemID: number,
  bond: Bond,
  bondProps: Partial<BondAttributes>,
): Action {
  const action = new Action();
  let newItemId = itemID;
  if (isBondFlipRequested(bond, bondProps)) {
    action.mergeWith(fromBondFlipping(restruct, itemID));
    newItemId = (action.operations[1] as BondAdd).data.bid as number;
  }
  // if bondTool is stereo and equal to bond for change

  const loop =
    bondProps.type !== undefined && plainBondTypes.includes(bondProps.type)
      ? plainBondTypes
      : undefined;
  if (
    loop &&
    bondProps.stereo === Bond.PATTERN.STEREO.NONE &&
    bondProps.type === Bond.PATTERN.TYPE.SINGLE &&
    bond.stereo === Bond.PATTERN.STEREO.NONE
  ) {
    // if `Single bond` tool is chosen and bond for change in `plainBondTypes`
    bondProps.type = loop[(loop.indexOf(bond.type) + 1) % loop.length];
  }

  return fromBondsAttributes(restruct, newItemId, bondProps).mergeWith(action);
}

function addAttachmentPointToSuperatom(
  sgroup: ReSGroup,
  beginAtomId: number,
  endAtomId: number,
) {
  (sgroup.item?.atoms ?? []).forEach((atomId) => {
    if (beginAtomId === atomId || endAtomId === atomId) {
      if (
        !(sgroup.item as SGroup)
          .getAttachmentPoints()
          .map((attachmentPoint) => attachmentPoint.atomId)
          .includes(atomId)
      )
        sgroup.item?.addAttachmentPoint(
          new SGroupAttachmentPoint(atomId, undefined, undefined),
        );
    }
  });
}

export function removeAttachmentPointFromSuperatom(
  sgroup: ReSGroup,
  beginAtomId: number | undefined,
  endAtomId: number | undefined,
  action: Action,
  restruct: ReStruct,
) {
  (sgroup.item?.atoms ?? []).forEach((atomId) => {
    if (beginAtomId !== atomId && endAtomId !== atomId) {
      return;
    }

    const anotherSideAtomId = beginAtomId === atomId ? endAtomId : beginAtomId;
    action.mergeWith(
      fromSgroupAttachmentPointRemove(
        restruct,
        sgroup.item?.id as number,
        atomId,
        anotherSideAtomId,
        false,
      ),
    );
  });
}

/** Two new carbons, in the widest gap between the bonds an atom has. */
export function fromTwoMethylsAddition(
  restruct: ReStruct,
  atomId: number,
): Action {
  const action = new Action();
  const struct = restruct.molecule;
  const atom = struct.atoms.get(atomId);
  if (!atom) {
    return action;
  }

  const angles = (struct.atomGetNeighbors(atomId) ?? [])
    .flatMap(({ aid }) => {
      const neighbor = struct.atoms.get(aid);
      return neighbor ? [Vec2.diff(neighbor.pp, atom.pp).oxAngle()] : [];
    })
    .sort((a, b) => a - b);
  if (angles.length === 0) {
    angles.push(Math.PI / 2);
  }
  const [gap, start] = angles
    .map((angle, i) => [
      (angles[i + 1] ?? angles[0] + 2 * Math.PI) - angle,
      angle,
    ])
    .reduce((widest, next) => (next[0] > widest[0] ? next : widest));

  [1, 2].forEach((third) => {
    const end = new Vec2(1, 0).rotate(start + (gap * third) / 3).add(atom.pp);
    const [bondAction] = fromBondAddition(
      restruct,
      { type: Bond.PATTERN.TYPE.SINGLE, stereo: Bond.PATTERN.STEREO.NONE },
      atomId,
      { label: 'C' },
      undefined,
      end,
    );
    action.mergeWith(bondAction);
  });
  return action;
}
