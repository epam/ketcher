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

import { Atom, type AtomAttributes } from 'domain/entities/atom';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { RGroup } from 'domain/entities/rgroup';
import {
  AtomAdd,
  AtomAttribute,
  CalcImplicitH,
  FragmentAdd,
  FragmentAddStereoAtom,
  FragmentDelete,
  FragmentDeleteStereoAtom,
  SGroupAtomAdd,
} from '../operations';
import {
  type AtomAttributeName,
  atomGetAttribute,
  atomGetSGroups,
} from './utilities';
import { fromRGroupFragment, fromUpdateIfThen } from './rgroup';
import { fromBondStereoUpdate } from './bondStereo';

import { Action } from './action';
import { isNumber } from 'lodash';
import { without } from 'lodash/fp';
import type { Pile } from 'domain/entities/pile';
import type { Point } from 'domain/entities/vec2';
import type ReStruct from 'application/render/restruct/restruct';
import { assert } from 'utilities';
import { isAtomLabelAllowedByHapticBonds } from 'domain/helpers/hapticBond';

export function fromAtomAddition(
  restruct: ReStruct,
  pos: Point | null,
  atom?: Partial<AtomAttributes>,
  fragmentId: number | null = null,
) {
  const atomAttributes: Partial<AtomAttributes> = { ...atom };
  const action = new Action();

  if (fragmentId === null) {
    const fragmentAdd = new FragmentAdd();
    action.addOp(fragmentAdd.perform(restruct));
    assert(fragmentAdd.frid !== null, 'Fragment was not added');
    atomAttributes.fragment = fragmentAdd.frid;
  } else {
    atomAttributes.fragment = fragmentId;
  }

  const atomAdd = new AtomAdd(atomAttributes, pos ?? undefined);
  action.addOp(atomAdd.perform(restruct));
  const { aid } = atomAdd.data;
  assert(aid !== null, 'Atom was not added');
  action.addOp(new CalcImplicitH([aid]).perform(restruct));

  return action;
}

export function fromAtomsAttributes(
  restruct: ReStruct,
  ids: Array<number> | number,
  attributes: Partial<AtomAttributes> | null | undefined,
  reset: boolean | null,
) {
  const action = new Action();
  const aids = Array.isArray(ids) ? ids : [ids];
  const atomAttributes = attributes ?? {};
  // Object.keys is typed as string[]; Atom.attrlist is keyed by atom attribute names
  const attributeNames = Object.keys(Atom.attrlist) as AtomAttributeName[];

  aids.forEach((atomId) => {
    const atom = restruct.molecule.atoms.get(atomId);
    assert(atom != undefined);

    let resultingLabel: string | undefined;
    if ('label' in atomAttributes) {
      resultingLabel = atomAttributes.label;
    } else if (reset) {
      resultingLabel = Atom.attrGetDefault('label');
    } else {
      resultingLabel = atom.label;
    }
    if (resultingLabel !== atom.label) {
      if (
        typeof resultingLabel !== 'string' ||
        !isAtomLabelAllowedByHapticBonds(
          restruct.molecule,
          atomId,
          resultingLabel,
        )
      ) {
        return;
      }
    }

    attributeNames.forEach((key) => {
      const hasAttribute = Object.hasOwn(atomAttributes, key);
      if (key === 'attachmentPoints' && !hasAttribute) return;
      if (!reset && !hasAttribute) return;

      const value = hasAttribute
        ? atomAttributes[key]
        : Atom.attrGetDefault(key);

      switch (key) {
        case 'stereoLabel':
        case 'stereoParity': {
          if (value && hasAttribute) {
            action.addOp(
              new AtomAttribute(atomId, key, value).perform(restruct),
            );
          }
          break;
        }
        default: {
          action.addOp(new AtomAttribute(atomId, key, value).perform(restruct));
          break;
        }
      }
    });

    if (
      !reset &&
      'label' in atomAttributes &&
      atomAttributes.label !== null &&
      atomAttributes.label !== 'L#' &&
      !('atomList' in atomAttributes)
    ) {
      action.addOp(
        new AtomAttribute(atomId, 'atomList', null).perform(restruct),
      );
    }

    action.addOp(new CalcImplicitH([atomId]).perform(restruct));

    const atomNeighbors = restruct.molecule.atomGetNeighbors(atomId);
    const bond = restruct.molecule.bonds.get(atomNeighbors?.[0]?.bid as number);
    if (bond) {
      action.mergeWith(fromBondStereoUpdate(restruct, bond));
    }
    // when a heteroatom connects to an aromatic ring it's necessary to add a ImplicitHCount
    // property to this atom to specify the number of hydrogens on it.
    if (Atom.isInAromatizedRing(restruct.molecule, atomId)) {
      action.addOp(
        new AtomAttribute(atomId, 'implicitHCount', atom.implicitH).perform(
          restruct,
        ),
      );
    }
  });

  return action;
}

export { fromStereoAtomAttributes as fromStereoAtomAttrs } from './bondStereo';

export function fromAtomsFragmentAttribute(
  restruct: ReStruct,
  aids: number[] | Pile<number>,
  newfrid: number,
) {
  const action = new Action();

  aids.forEach((aid) => {
    const atom = restruct.molecule.atoms.get(aid);
    assert(atom !== undefined, `Atom ${aid} was not found`);
    const sgroup = restruct.molecule.getGroupFromAtomId(aid);
    const oldfrid = atom.fragment;

    if (sgroup instanceof MonomerMicromolecule) {
      return;
    }

    action.addOp(new AtomAttribute(aid, 'fragment', newfrid));

    if (atom.stereoLabel === null) {
      return;
    }

    action.addOp(new FragmentAddStereoAtom(newfrid, aid));
    action.addOp(new FragmentDeleteStereoAtom(oldfrid, aid));
  });

  return action.perform(restruct);
}

export function mergeFragmentsIfNeeded(
  action: Action,
  restruct: ReStruct,
  sourceId: number,
  destinationId: number,
) {
  const frid = atomGetAttribute(restruct, sourceId, 'fragment');
  const frid2 = atomGetAttribute(restruct, destinationId, 'fragment');
  assert(isNumber(frid), `Fragment of atom ${sourceId} was not found`);

  const struct = restruct.molecule;

  if (frid2 !== frid && isNumber(frid2) && struct.frags.has(frid2)) {
    const rgid = RGroup.findRGroupByFragment(struct.rgroups, frid2);
    if (rgid !== undefined) {
      action
        .mergeWith(fromRGroupFragment(restruct, null, frid2))
        .mergeWith(fromUpdateIfThen(restruct, 0, rgid));
    }

    const fridAtoms = struct.getFragmentIds(frid);

    const atomsToNewFrag: number[] = [];
    struct.atoms.forEach((atom, aid) => {
      if (atom.fragment === frid2) atomsToNewFrag.push(aid);
    });
    const moveAtomsAction = fromAtomsFragmentAttribute(
      restruct,
      atomsToNewFrag,
      frid,
    );

    mergeSgroups(action, restruct, fridAtoms, destinationId);
    action.addOp(new FragmentDelete(frid2).perform(restruct));
    action.mergeWith(moveAtomsAction);
  }

  return frid;
}

export function mergeSgroups(
  action: Action,
  restruct: ReStruct,
  sourceAtoms: number[] | Pile<number>,
  destinationAtom: number,
) {
  const sgroups = atomGetSGroups(restruct, destinationAtom);

  sgroups.forEach((sid) => {
    const sgroup = restruct.molecule.sgroups.get(sid);
    assert(sgroup !== undefined, `S-group ${sid} was not found`);
    // A missing context matches none of the not-expanded ones, so it must not
    // skip the s-group here
    const context = sgroup.data.context ?? '';
    const notExpandedContexts = ['Atom', 'Bond', 'Group'];
    if (sgroup.type === 'DAT' && notExpandedContexts.includes(context)) {
      return;
    }
    // `without` operates on arrays only. A Pile reaching here yields no atoms,
    // which is the existing behaviour of the fragment merge path.
    const sourceAtomList = Array.isArray(sourceAtoms) ? sourceAtoms : [];
    const atomsToSgroup = without(sgroup.atoms, sourceAtomList);
    atomsToSgroup.forEach((aid) =>
      action.addOp(new SGroupAtomAdd(sid, aid).perform(restruct)),
    );
  });
}

export function checkAtomValence(restruct: ReStruct, atomId: number) {
  const action = new Action();

  if (!restruct.atoms.has(atomId)) return action;

  action.addOp(new CalcImplicitH([atomId]));

  return action.perform(restruct);
}
