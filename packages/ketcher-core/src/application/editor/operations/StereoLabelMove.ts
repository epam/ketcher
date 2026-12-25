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

import { Vec2 } from 'domain/entities/vec2';

import { BaseOperation } from './BaseOperation';
import { OperationType } from './OperationType';
import type { ReStruct } from '../../render';

export type StereoLabelOwner = 'atoms' | 'bonds';
/** `cip`: (R)/(S)/(E)/(Z) label; `enhanced`: &n/orn/abs label (atoms only). */
export type StereoLabelKind = 'cip' | 'enhanced';

type StereoLabelMoveData = {
  owner: StereoLabelOwner;
  id: number;
  kind: StereoLabelKind;
  delta: Vec2;
};

/**
 * Shifts a stereo label from its default place by `delta` (model units).
 * The offset lives on the owning Atom/Bond and is never serialized.
 */
export class StereoLabelMove extends BaseOperation<StereoLabelMoveData> {
  constructor(
    owner: StereoLabelOwner,
    id: number,
    kind: StereoLabelKind,
    delta: Vec2,
  ) {
    super(OperationType.STEREO_LABEL_MOVE);
    this.data = { owner, id, kind, delta };
  }

  execute(restruct: ReStruct) {
    const { owner, id, kind, delta } = this.data;

    if (owner === 'atoms') {
      const atom = restruct.molecule.atoms.get(id);
      if (!atom) return;
      if (kind === 'enhanced') {
        atom.stereoLabelOffset = sumOffset(atom.stereoLabelOffset, delta);
      } else {
        atom.cipLabelOffset = sumOffset(atom.cipLabelOffset, delta);
      }
    } else {
      // Bonds carry only a CIP label: (E)/(Z).
      const bond = restruct.molecule.bonds.get(id);
      if (!bond || kind !== 'cip') return;
      bond.cipLabelOffset = sumOffset(bond.cipLabelOffset, delta);
    }

    BaseOperation.invalidateItem(restruct, owner, id, 1);
  }

  invert() {
    const { owner, id, kind, delta } = this.data;
    return new StereoLabelMove(owner, id, kind, delta.negated());
  }

  isDummy() {
    const { delta } = this.data;
    return delta.x === 0 && delta.y === 0;
  }
}

function sumOffset(current: Vec2 | undefined, delta: Vec2): Vec2 | undefined {
  const next = Vec2.sum(current ?? new Vec2(), delta);
  // Back at the default place: drop the offset so the label renders exactly as never moved.
  return next.x === 0 && next.y === 0 ? undefined : next;
}
