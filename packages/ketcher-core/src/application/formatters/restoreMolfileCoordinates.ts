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

interface KetStructure {
  atoms?: Array<{ location?: number[] }>;
  sgroups?: Array<{ x?: number; y?: number }>;
  fragments?: KetStructure[];
}

const COUNTS_LINE_V2000 = /V2000\s*$/m;
const MOLFILE_DECIMALS = 4;

/**
 * Returns the number with four decimals that Indigo read, or the value itself
 * when it is not such a number (for example a coordinate Indigo calculated).
 */
function restoreNumber(value: number): number {
  const rounded = Number(value.toFixed(MOLFILE_DECIMALS));
  return Math.fround(rounded) === Math.fround(value) ? rounded : value;
}

function restoreStructure(structure: KetStructure): boolean {
  let isChanged = false;
  structure.atoms?.forEach((atom) => {
    if (!Array.isArray(atom.location)) {
      return;
    }
    const location = atom.location.map((value) =>
      typeof value === 'number' ? restoreNumber(value) : value,
    );
    if (location.some((value, index) => value !== atom.location?.[index])) {
      atom.location = location;
      isChanged = true;
    }
  });
  structure.sgroups?.forEach((sgroup) => {
    // The position of a data S-group label has four decimals as well.
    (['x', 'y'] as const).forEach((axis) => {
      const value = sgroup[axis];
      if (typeof value !== 'number') {
        return;
      }
      const restored = restoreNumber(value);
      if (restored !== value) {
        sgroup[axis] = restored;
        isChanged = true;
      }
    });
  });
  structure.fragments?.forEach((fragment) => {
    isChanged = restoreStructure(fragment) || isChanged;
  });
  return isChanged;
}

/**
 * A V2000 molfile gives coordinates with four decimals. Indigo keeps them as
 * single-precision numbers, so 5.9038 comes back as 5.903800010681152. The
 * difference is enough to move a label by a pixel and to change the last
 * digits of a saved file. The value of the file is put back when it is the
 * same single-precision number, so nothing else is changed.
 */
export function restoreMolfileCoordinates(
  ket: string,
  molfile: string,
): string {
  if (!COUNTS_LINE_V2000.test(molfile)) {
    return ket;
  }

  let parsedKet: Record<string, KetStructure | undefined>;
  try {
    parsedKet = JSON.parse(ket);
  } catch {
    return ket;
  }

  let isChanged = false;
  Object.values(parsedKet).forEach((node) => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      isChanged = restoreStructure(node) || isChanged;
    }
  });

  return isChanged ? JSON.stringify(parsedKet) : ket;
}
