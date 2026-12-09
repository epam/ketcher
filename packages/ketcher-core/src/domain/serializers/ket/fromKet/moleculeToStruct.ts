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

import { SGroup } from 'domain/entities/sgroup';
import { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import { SGroupAttachmentPoint } from 'domain/entities/sGroupAttachmentPoint';
import { ifDef } from 'utilities';
import {
  addRGroupAttachmentPointsToStruct,
  mergeFragmentsToStruct,
} from './mergeFragmentsToStruct';
import {
  atomToStruct,
  bondToStruct,
  rglabelToStruct,
} from './atomBondToStruct';
import type {
  KetItem,
  KetMoleculeNode,
  KetSGroupAttachmentPointNode,
  KetSGroupNode,
} from '../types';

type KetMoleculeItem = KetItem & {
  atoms?: KetMoleculeNode['atoms'];
  bonds?: KetMoleculeNode['bonds'];
  sgroups?: KetMoleculeNode['sgroups'];
  properties?: KetMoleculeNode['properties'];
};

export function moleculeToStruct(ketItem: KetMoleculeItem): Struct {
  const struct = mergeFragmentsToStruct(ketItem, new Struct());

  if (ketItem.atoms) {
    ketItem.atoms.forEach((atom) => {
      let atomId: number | undefined =
        atom.type === 'rg-label'
          ? struct.atoms.add(rglabelToStruct(atom))
          : undefined;
      if (!atom.type || atom.type === 'atom-list') {
        atomId = struct.atoms.add(atomToStruct(atom));
      }
      if (atomId !== undefined) {
        addRGroupAttachmentPointsToStruct(
          struct,
          atomId,
          atom.attachmentPoints,
          atom.selected,
        );
      }
    });
  }

  if (ketItem.bonds) {
    ketItem.bonds.forEach((bond) => struct.bonds.add(bondToStruct(bond)));
  }

  // Fragment S-groups number their atoms inside the fragment, and fragment
  // atoms are added to the struct first, in order.
  let fragmentAtomsOffset = 0;
  ketItem.fragments?.forEach((fragment) => {
    addSGroupsToStruct(struct, fragment.sgroups, fragmentAtomsOffset);
    fragmentAtomsOffset += fragment.atoms?.length ?? 0;
  });
  addSGroupsToStruct(struct, ketItem.sgroups);

  struct.initHalfBonds();
  struct.initNeighbors();
  struct.markFragments(ketItem.properties);
  struct.bindSGroupsToFunctionalGroups();

  return struct;
}

function addSGroupsToStruct(
  struct: Struct,
  sgroups: KetSGroupNode[] | undefined,
  atomsOffset = 0,
) {
  sgroups?.forEach((sgroupData) => {
    const sgroup = sgroupToStruct(shiftSGroupAtoms(sgroupData, atomsOffset));
    // Drop dangling atom references (atom ids absent from the struct). A malformed
    // file can reference a non-existent atom; without this the whole S-group is later
    // silently discarded when the struct is reconstructed/cloned (Struct.clone).
    // Mirrors the MOL parser (SGroup.filter + empty-group removal in mol/v2000.ts).
    const hasOriginalAtoms = sgroup.atoms.length > 0;
    sgroup.atoms = sgroup.atoms.filter((atomId) => struct.atoms.has(atomId));
    if (hasOriginalAtoms && sgroup.atoms.length === 0) {
      return; // all references were invalid — skip this malformed S-group
    }
    setDataSGroupLabelPosition(struct, sgroup, sgroupData);
    const id = struct.sgroups.add(sgroup);
    sgroup.id = id;
  });
}

function shiftSGroupAtoms(
  source: KetSGroupNode,
  atomsOffset: number,
): KetSGroupNode {
  if (atomsOffset === 0) {
    return source;
  }
  const shift = (atomId: number | undefined) =>
    typeof atomId === 'number' ? atomId + atomsOffset : atomId;

  return {
    ...source,
    atoms: source.atoms?.map((atomId) => atomId + atomsOffset),
    attachmentPoints: source.attachmentPoints?.map((attachmentPoint) => ({
      ...attachmentPoint,
      attachmentAtom: shift(attachmentPoint.attachmentAtom),
      leavingAtom: shift(attachmentPoint.leavingAtom),
    })),
  };
}

// A data S-group keeps the label position the KET gives. A relative position
// is counted from the centre of the group's atoms. Without a position the
// label is placed when it is drawn. Indigo writes 0, 0 for "no position".
function setDataSGroupLabelPosition(
  struct: Struct,
  sgroup: SGroup,
  source: KetSGroupNode,
): void {
  const { x, y } = source;
  if (sgroup.type !== 'DAT' || typeof x !== 'number' || typeof y !== 'number') {
    return;
  }
  if (x === 0 && y === 0) {
    return;
  }
  const position = new Vec2(x, -y);
  sgroup.pp = sgroup.data.absolute
    ? position
    : position.add(SGroup.getMassCentre(struct, sgroup.atoms));
}

type KetAttachmentPoint = KetSGroupAttachmentPointNode & {
  attachmentAtom: number;
};

export function sgroupToStruct(source: KetSGroupNode): SGroup {
  const sgroupType = source.type ?? 'GEN';
  const sgroup = new SGroup(sgroupType);
  ifDef(sgroup, 'atoms', source.atoms);
  switch (sgroupType) {
    case 'MUL': {
      ifDef(sgroup.data, 'mul', source.mul);
      break;
    }
    case 'SRU': {
      ifDef(sgroup.data, 'subscript', source.subscript);
      ifDef(sgroup.data, 'connectivity', source.connectivity?.toLowerCase());
      break;
    }
    case 'COP': {
      // Indigo writes the subtype in upper case, the editor keeps it in lower case.
      ifDef(sgroup.data, 'subtype', source.subtype?.toLowerCase());
      ifDef(sgroup.data, 'connectivity', source.connectivity?.toLowerCase());
      break;
    }
    case 'SUP': {
      ifDef(sgroup.data, 'name', source.name);
      ifDef(sgroup.data, 'expanded', source.expanded);
      ifDef(sgroup.data, 'class', source.class);
      ifDef(sgroup, 'id', source.id);
      source.attachmentPoints?.forEach(
        (sourceAttachmentPoint, sourceAttachmentPointIndex: number) => {
          const { attachmentAtom } = sourceAttachmentPoint;
          if (typeof attachmentAtom !== 'number') {
            return;
          }
          sgroup.addAttachmentPoint(
            sgroupAttachmentPointToStruct(
              {
                ...sourceAttachmentPoint,
                attachmentAtom,
              },
              sourceAttachmentPointIndex + 1,
            ),
          );
        },
      );
      break;
    }
    case 'DAT': {
      ifDef(sgroup.data, 'absolute', source.placement);
      ifDef(sgroup.data, 'attached', source.display);
      ifDef(sgroup.data, 'context', source.context);
      ifDef(sgroup.data, 'fieldName', source.fieldName);
      ifDef(sgroup.data, 'fieldValue', source.fieldData);
      break;
    }
    case 'GEN':
    default: {
      break;
    }
  }
  return sgroup;
}

function sgroupAttachmentPointToStruct(
  source: KetAttachmentPoint,
  attachmentPointNumber?: number,
): SGroupAttachmentPoint {
  const atomId = source.attachmentAtom;
  const leavingAtomId = source.leavingAtom;
  const attachmentId = source.attachmentId;

  return new SGroupAttachmentPoint(
    atomId,
    leavingAtomId,
    attachmentId,
    attachmentId && !Number.isNaN(Number(attachmentId))
      ? Number(attachmentId)
      : attachmentPointNumber,
  );
}
