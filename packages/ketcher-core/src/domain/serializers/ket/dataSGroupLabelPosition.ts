/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';

/*
The label position of a data S-group in the KET that Indigo gives for a molfile
and takes to write one: "x" and "y", with the y axis up.

An absolute position is the place of the label.

A relative position in a molfile is counted by Ketcher from the centre of the
group's atoms. Indigo counts it from the first atom of the group, and gives it
in KET from the centre of the atoms. So the KET value is the molfile value
moved by the way from the centre to the first atom, and it is moved back here.
*/

function fromFirstAtomToCentre(struct: Struct, sgroup: SGroup): Vec2 {
  const firstAtom = struct.atoms.get(sgroup.atoms[0]);
  if (!firstAtom) {
    return new Vec2();
  }
  return SGroup.getMassCentre(struct, sgroup.atoms).sub(firstAtom.pp);
}

export function dataSGroupLabelPositionFromKet(
  struct: Struct,
  sgroup: SGroup,
  x: number,
  y: number,
  isAbsolute: boolean,
): Vec2 {
  const position = new Vec2(x, -y);
  if (isAbsolute) {
    return position;
  }
  return position
    .add(fromFirstAtomToCentre(struct, sgroup))
    .add(SGroup.getMassCentre(struct, sgroup.atoms));
}

export function dataSGroupLabelPositionToKet(
  struct: Struct,
  sgroup: SGroup,
): { x: number; y: number } | undefined {
  // The position is calculated when the label is drawn. Without it the
  // reader of the molfile calculates it again.
  if (!sgroup.pp) {
    return undefined;
  }
  const position = sgroup.data.absolute
    ? sgroup.pp
    : sgroup.pp
        .sub(SGroup.getMassCentre(struct, sgroup.atoms))
        .sub(fromFirstAtomToCentre(struct, sgroup));
  return { x: position.x, y: -position.y };
}
