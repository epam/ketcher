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

interface KetAtom {
  type?: string;
  $refs?: string[];
  location?: number[];
  implicitHCount?: number;
  [key: string]: unknown;
}

interface KetStructure {
  atoms?: KetAtom[];
  fragments?: KetStructure[];
}

type Position = [number, number];

const COUNTS_LINE_V2000 = /V2000\s*$/;
const ATOM_COUNT_END = 3;
const X_END = 10;
const Y_END = 20;
const SYMBOL_START = 31;
const SYMBOL_END = 34;
// Indigo returns coordinates as 32-bit floats.
const POSITION_TOLERANCE = 1e-3;

interface MolfileAtoms {
  plainRPositions: Position[];
}

function readMolfileAtoms(molfile: string): MolfileAtoms | undefined {
  const lines = molfile.split(/\r\n|\r|\n/);
  const plainRPositions: Position[] = [];
  let hasCountsLine = false;

  lines.forEach((line, lineIndex) => {
    if (!COUNTS_LINE_V2000.test(line)) {
      return;
    }
    hasCountsLine = true;
    const atomCount = Number.parseInt(line.slice(0, ATOM_COUNT_END), 10) || 0;
    lines.slice(lineIndex + 1, lineIndex + 1 + atomCount).forEach((atom) => {
      if (atom.slice(SYMBOL_START, SYMBOL_END).trim() === 'R') {
        plainRPositions.push([
          Number.parseFloat(atom.slice(0, X_END)),
          Number.parseFloat(atom.slice(X_END, Y_END)),
        ]);
      }
    });
  });

  return hasCountsLine ? { plainRPositions } : undefined;
}

function isAt(atom: KetAtom, positions: Position[]): boolean {
  const [x, y] = atom.location ?? [];
  return positions.some(
    (position) =>
      Math.abs(position[0] - x) < POSITION_TOLERANCE &&
      Math.abs(position[1] - y) < POSITION_TOLERANCE,
  );
}

function restoreAtoms(
  structure: KetStructure,
  molfileAtoms: MolfileAtoms,
): boolean {
  let isChanged = false;
  structure.atoms?.forEach((atom, index) => {
    if ('implicitHCount' in atom) {
      delete atom.implicitHCount;
      isChanged = true;
    }
    if (
      atom.type === 'rg-label' &&
      !atom.$refs?.length &&
      isAt(atom, molfileAtoms.plainRPositions) &&
      structure.atoms
    ) {
      const plainAtom: KetAtom = { label: 'R', ...atom };
      delete plainAtom.type;
      delete plainAtom.$refs;
      structure.atoms[index] = plainAtom;
      isChanged = true;
    }
  });
  structure.fragments?.forEach((fragment) => {
    isChanged = restoreAtoms(fragment, molfileAtoms) || isChanged;
  });
  return isChanged;
}

/**
 * Brings two things in the KET that Indigo returns for a V2000 molfile back
 * to what the file says.
 *
 * An atom "R" is a plain atom with the label R. Indigo returns it as an
 * R-group label without a number, the same as it returns "R#" without an
 * "M  RGP" entry, so the atom is found in the molfile by its position. Left as
 * it is, the atom is drawn as "R#" and Indigo rejects the structure when it is
 * sent back, for example by Layout.
 *
 * A V2000 molfile has no implicit hydrogen count: it gives a valence, which
 * Indigo returns as "explicitValence". Indigo adds "implicitHCount" by itself
 * to atoms with an unusual valence, and the editor would draw it as a query
 * label and send it back as if the user had set it.
 */
export function restoreMolfileAtoms(ket: string, molfile: string): string {
  const molfileAtoms = readMolfileAtoms(molfile);
  if (!molfileAtoms) {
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
      isChanged = restoreAtoms(node, molfileAtoms) || isChanged;
    }
  });

  return isChanged ? JSON.stringify(parsedKet) : ket;
}
