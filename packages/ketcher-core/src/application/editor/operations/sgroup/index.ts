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

import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { FunctionalGroup } from 'domain/entities/functionalGroup';
import { SGroup } from 'domain/entities/sgroup';
import { Vec2 } from 'domain/entities/vec2';
import { type ReStruct, ReSGroup } from '../../../render';

import { BaseOperation } from '../BaseOperation';
import { OperationPriority, OperationType } from '../OperationType';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';

type Data = {
  sgid?: number;
  type?: string;
  pp?: Vec2 | null;
  expanded?: boolean;
  name?: string;
  oldSgroup?: SGroup;
};

const SGROUP_TYPE_MAPPING: Record<string, string> = {
  nucleotideComponent: SGroup.TYPES.SUP,
};

class SGroupCreate extends BaseOperation {
  data: Data;

  constructor(
    sgroupId?: number,
    type?: string,
    pp?: Vec2,
    isExpanded?: boolean,
    name?: string,
    oldSgroup?: SGroup,
    private readonly monomer?: BaseMonomer,
  ) {
    super(OperationType.S_GROUP_CREATE);
    this.data = {
      sgid: sgroupId,
      type,
      pp,
      expanded: isExpanded,
      name,
      oldSgroup,
    };
  }

  execute(restruct: ReStruct) {
    const struct = restruct.molecule;
    const { sgid, type, pp, expanded: isExpanded, name, oldSgroup } = this.data;

    if (sgid === undefined || type === undefined) {
      return;
    }

    let sgroup: SGroup;

    if (oldSgroup && oldSgroup instanceof MonomerMicromolecule) {
      const monomerGroup = new MonomerMicromolecule(
        SGroup.TYPES.SUP,
        oldSgroup.monomer,
      );
      if (oldSgroup.monomerAtomIdMap) {
        monomerGroup.monomerAtomIdMap = new Map(oldSgroup.monomerAtomIdMap);
      }
      sgroup = monomerGroup;
    } else if (this.monomer) {
      sgroup = new MonomerMicromolecule(SGroup.TYPES.SUP, this.monomer);
    } else {
      sgroup = new SGroup(SGROUP_TYPE_MAPPING[type] || type);
    }

    sgroup.id = sgid;
    struct.sgroups.set(sgid, sgroup);

    if (pp) {
      sgroup.pp = new Vec2(pp);
    }

    if (isExpanded !== undefined) {
      sgroup.data.expanded = isExpanded;
      if (sgroup instanceof MonomerMicromolecule) {
        sgroup.setExpanded(isExpanded);
      }
    }

    if (name) {
      sgroup.data.name = name;
    }

    const existingSGroup = struct.sgroups.get(sgid);

    if (existingSGroup) {
      restruct.sgroups.set(sgid, new ReSGroup(existingSGroup));
      if (
        FunctionalGroup.isFunctionalGroup(sgroup) ||
        SGroup.isSuperAtom(sgroup)
      ) {
        restruct.molecule.functionalGroups.add(new FunctionalGroup(sgroup));
      }
    }
    this.data.sgid = sgid;
  }
}

class SGroupDelete extends BaseOperation {
  data: Data;

  constructor(sgroupId?: number) {
    super(OperationType.S_GROUP_DELETE, OperationPriority.S_GROUP_DELETE);
    this.data = { sgid: sgroupId };
  }

  execute(restruct: ReStruct) {
    const struct = restruct.molecule;
    const { sgid } = this.data;

    if (sgid === undefined) {
      return;
    }

    const sgroup = restruct.sgroups.get(sgid);
    const sgroupData = restruct.sgroupData.get(sgid);
    if (!sgroup) return;
    this.data.type = sgroup?.item?.type;
    this.data.pp = sgroup?.item?.pp;
    this.data.oldSgroup = sgroup.item;

    if (sgroupData && sgroup?.item?.type === 'DAT') {
      restruct.clearVisel(sgroupData.visel);
      restruct.sgroupData.delete(sgid);
    }

    restruct.clearVisel(sgroup.visel);
    if (sgroup?.item?.atoms?.length !== 0) {
      throw new Error('S-Group not empty!');
    }

    if (
      FunctionalGroup.isFunctionalGroup(sgroup.item) ||
      SGroup.isSuperAtom(sgroup.item)
    ) {
      let relatedFGroupId;
      this.data.name = sgroup.item.data.name;
      this.data.expanded = sgroup.item.isExpanded();
      restruct.molecule.functionalGroups.forEach((fg, fgid) => {
        if (fg.relatedSGroupId === sgid) {
          relatedFGroupId = fgid;
        }
      });
      restruct.molecule.functionalGroups.delete(relatedFGroupId);
    }

    restruct.sgroups.delete(sgid);
    struct.sgroups.delete(sgid);
  }
}

SGroupCreate.InverseConstructor = SGroupDelete;
SGroupDelete.InverseConstructor = SGroupCreate;

export { SGroupCreate, SGroupDelete };
export * from './sgroupAtom';
export * from './SGroupAttribute';
export * from './SGroupDataMove';
export * from './sgroupHierarchy';
export * from './sgroupAttachmentPoints';
