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

import type { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { dataSGroupLabelPositionFromKet } from 'domain/serializers/ket/dataSGroupLabelPosition';

interface KetSGroup {
  type?: string;
  atoms?: number[];
  x?: number;
  y?: number;
  placement?: boolean;
}

function collectSGroups(ket: string): KetSGroup[] | undefined {
  try {
    const parsedKet = JSON.parse(ket);
    const sgroups: KetSGroup[] = [];
    parsedKet.root?.nodes?.forEach((node: { $ref?: string }) => {
      const structure = node.$ref ? parsedKet[node.$ref] : undefined;
      if (Array.isArray(structure?.sgroups)) {
        sgroups.push(...structure.sgroups);
      }
    });
    return sgroups;
  } catch {
    return undefined;
  }
}

function isSameDataSGroup(sgroup: SGroup, source: KetSGroup): boolean {
  return (
    sgroup.type === 'DAT' &&
    source.type === 'DAT' &&
    source.atoms?.length === sgroup.atoms.length
  );
}

// Indigo writes 0, 0 when the file has no position.
function hasPosition(
  source: KetSGroup,
): source is KetSGroup & { x: number; y: number } {
  return (
    typeof source.x === 'number' &&
    typeof source.y === 'number' &&
    !(source.x === 0 && source.y === 0)
  );
}

/**
 * A V2000 molfile gives the position of a data S-group label. Indigo passes it
 * on in KET as "x" and "y", which the KET reader does not take, so the label
 * would be drawn at a calculated place. When the file has no position Indigo
 * writes 0, 0, and the calculated place is kept.
 */
export function restoreMolfileDataSGroupPositions(
  struct: Struct,
  ket: string,
): void {
  const ketSGroups = collectSGroups(ket);
  // The S-groups of the structure are in the order of the KET. If the counts
  // differ, some were dropped on reading and the two cannot be paired.
  if (!ketSGroups || ketSGroups.length !== struct.sgroups.size) {
    return;
  }

  [...struct.sgroups.values()].forEach((sgroup, index) => {
    const source = ketSGroups[index];
    if (!isSameDataSGroup(sgroup, source) || !hasPosition(source)) {
      return;
    }
    sgroup.pp = dataSGroupLabelPositionFromKet(
      struct,
      sgroup,
      source.x,
      source.y,
      source.placement !== false,
    );
  });
}
