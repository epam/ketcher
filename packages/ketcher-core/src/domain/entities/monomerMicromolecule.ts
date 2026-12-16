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
import type { Struct } from 'domain/entities/struct';
import { assert } from 'utilities';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';

export class MonomerMicromolecule extends SGroup {
  public monomerAtomIdMap?: ReadonlyMap<number, number>;

  public static clone(
    monomerMicromolecule: MonomerMicromolecule,
    atomIdMap?: Map<number, number>,
    shouldCloneAttachmentPoints = false,
  ) {
    const monomerMicromoleculeClone = new MonomerMicromolecule(
      monomerMicromolecule.type,
      monomerMicromolecule.monomer,
    );
    monomerMicromoleculeClone.pp = monomerMicromolecule.pp;
    monomerMicromoleculeClone.atoms = atomIdMap
      ? monomerMicromolecule.atoms.map((element) => {
          const mappedAtomId = atomIdMap.get(element);
          assert(mappedAtomId !== undefined);
          return mappedAtomId;
        })
      : monomerMicromolecule.atoms;
    monomerMicromoleculeClone.data.expanded = monomerMicromolecule.isExpanded();
    monomerMicromoleculeClone.data.name = monomerMicromolecule.data.name;
    if (monomerMicromolecule.monomerAtomIdMap) {
      monomerMicromoleculeClone.monomerAtomIdMap = new Map(
        [...monomerMicromolecule.monomerAtomIdMap].flatMap(([sourceId, id]) => {
          const mappedId = atomIdMap ? atomIdMap.get(id) : id;
          return mappedId === undefined ? [] : [[sourceId, mappedId] as const];
        }),
      );
    }
    if (shouldCloneAttachmentPoints && atomIdMap) {
      monomerMicromoleculeClone.addAttachmentPoints(
        monomerMicromolecule.cloneAttachmentPoints(atomIdMap),
        false,
      );
    }

    return monomerMicromoleculeClone;
  }

  constructor(
    type: string,
    public monomer: BaseMonomer,
  ) {
    super(type);
    this.data.absolute = false;
    this.data.attached = false;
    this.data.expanded = Boolean(monomer.monomerItem.expanded);
  }

  private ensureMonomerItemMutable(): void {
    if (Object.isFrozen(this.monomer.monomerItem)) {
      this.monomer.monomerItem = { ...this.monomer.monomerItem };
    }
  }

  public get isMonomer() {
    return true;
  }

  public setExpanded(expanded: boolean): void {
    this.ensureMonomerItemMutable();
    this.monomer.monomerItem.expanded = expanded;
  }

  public override getContractedPosition(struct: Struct) {
    assert(this.pp);
    const sgroupContractedPosition = super.getContractedPosition(struct);
    return { position: this.pp, atomId: sgroupContractedPosition.atomId };
  }
}
