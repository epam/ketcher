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

interface MolfileAtom {
  label: string;
  location: [number, number, number];
}

interface KetAtom {
  type?: string;
  label?: string;
  location?: number[];
}

interface KetStructure {
  type?: string;
  rlogic?: { number?: number };
  atoms?: KetAtom[];
  fragments?: KetStructure[];
}

// The members of every R-group, in the order of the file.
type RGroupMembers = Map<number, MolfileAtom[][]>;

const LINE_BREAK = /\r\n|\r|\n/;
const RGROUP_FILE_START = '$MDL';
const COUNTS_LINE_V2000 = /V2000\s*$/;
const ATOM_COUNT_END = 3;
const COORDINATE_WIDTH = 10;
const LABEL_START = 31;
const LABEL_END = 34;
const RGROUP_REFERENCE = /^rg(\d+)$/;
const TOLERANCE = 1e-4;

function parseAtomBlock(
  lines: string[],
  countsLineIndex: number,
): MolfileAtom[] | undefined {
  const countsLine = lines.at(countsLineIndex);
  if (countsLine === undefined || !COUNTS_LINE_V2000.test(countsLine)) {
    return undefined;
  }
  const atomCount = Number.parseInt(countsLine.slice(0, ATOM_COUNT_END), 10);
  if (Number.isNaN(atomCount)) {
    return undefined;
  }

  const atoms: MolfileAtom[] = [];
  for (let index = 1; index <= atomCount; index++) {
    const line = lines.at(countsLineIndex + index);
    if (line === undefined) {
      return undefined;
    }
    const location = [0, 1, 2].map((axis) =>
      Number.parseFloat(
        line.slice(axis * COORDINATE_WIDTH, (axis + 1) * COORDINATE_WIDTH),
      ),
    ) as [number, number, number];
    if (location.some(Number.isNaN)) {
      return undefined;
    }
    atoms.push({ label: line.slice(LABEL_START, LABEL_END).trim(), location });
  }
  return atoms;
}

// Returns the member list of the R-group whose number is on the line.
function startRGroup(
  members: RGroupMembers,
  numberLine: string | undefined,
): MolfileAtom[][] | null {
  const rgroupNumber = Number.parseInt(numberLine ?? '', 10);
  if (Number.isNaN(rgroupNumber)) {
    return null;
  }
  const rgroupMembers = members.get(rgroupNumber) ?? [];
  members.set(rgroupNumber, rgroupMembers);
  return rgroupMembers;
}

function addMember(
  rgroupMembers: MolfileAtom[][],
  lines: string[],
  countsLineIndex: number,
): boolean {
  const atoms = parseAtomBlock(lines, countsLineIndex);
  if (atoms) {
    rgroupMembers.push(atoms);
  }
  return atoms !== undefined;
}

function parseRGroupMembers(molfile: string): RGroupMembers | undefined {
  const lines = molfile.split(LINE_BREAK);
  const firstLine = lines.find((line) => line.trim() !== '');
  if (!firstLine?.trim().startsWith(RGROUP_FILE_START)) {
    return undefined;
  }

  const members: RGroupMembers = new Map();
  // The members of the R-group that is open at the current line.
  let openMembers: MolfileAtom[][] | null = null;
  for (let index = 0; index < lines.length; index++) {
    switch (lines[index].trim()) {
      case '$RGP':
        openMembers = startRGroup(members, lines[index + 1]);
        if (!openMembers) {
          return undefined;
        }
        break;
      case '$END RGP':
        openMembers = null;
        break;
      case '$CTAB':
        if (openMembers && !addMember(openMembers, lines, index + 1)) {
          return undefined;
        }
        break;
      default:
        break;
    }
  }
  return members;
}

function collectKetRGroups(
  parsedKet: Record<string, unknown>,
): Map<number, KetStructure[]> | undefined {
  const rgroups = new Map<number, KetStructure[]>();
  const nodes = (parsedKet.root as { nodes?: Array<{ $ref?: string }> })?.nodes;
  if (!Array.isArray(nodes)) {
    return undefined;
  }
  for (const node of nodes) {
    const structure = node?.$ref
      ? (parsedKet[node.$ref] as KetStructure | undefined)
      : undefined;
    if (structure?.type !== 'rgroup') {
      continue;
    }
    const rgroupNumber =
      structure.rlogic?.number ??
      Number.parseInt(RGROUP_REFERENCE.exec(node.$ref ?? '')?.[1] ?? '', 10);
    if (Number.isNaN(rgroupNumber) || rgroups.has(rgroupNumber)) {
      return undefined;
    }
    // A group with one member has its atoms in the group itself.
    rgroups.set(rgroupNumber, structure.fragments ?? [structure]);
  }
  return rgroups;
}

function isSameAtom(ketAtom: KetAtom, molfileAtom: MolfileAtom): boolean {
  if (!Array.isArray(ketAtom.location)) {
    return false;
  }
  if (ketAtom.type === 'rg-label') {
    return molfileAtom.label === 'R#';
  }
  if (ketAtom.type === 'atom-list') {
    return molfileAtom.label === 'L';
  }
  return ketAtom.label === molfileAtom.label;
}

function isSameMember(
  ketMember: KetStructure,
  molfileAtoms: MolfileAtom[],
): boolean {
  const ketAtoms = ketMember.atoms ?? [];
  return (
    ketAtoms.length === molfileAtoms.length &&
    ketAtoms.every((atom, index) => isSameAtom(atom, molfileAtoms[index]))
  );
}

function isSameRGroups(
  ketRGroups: Map<number, KetStructure[]>,
  molfileRGroups: RGroupMembers,
): boolean {
  return (
    ketRGroups.size === molfileRGroups.size &&
    [...molfileRGroups].every(([rgroupNumber, molfileMembers]) => {
      const ketMembers = ketRGroups.get(rgroupNumber);
      return (
        ketMembers?.length === molfileMembers.length &&
        ketMembers.every((member, index) =>
          isSameMember(member, molfileMembers[index]),
        )
      );
    })
  );
}

function restoreLocations(
  ketMember: KetStructure,
  molfileAtoms: MolfileAtom[],
): boolean {
  let isChanged = false;
  ketMember.atoms?.forEach((atom, index) => {
    const { location } = molfileAtoms[index];
    const isMoved = location.some(
      (value, axis) =>
        Math.abs(value - (atom.location?.[axis] ?? 0)) > TOLERANCE,
    );
    if (isMoved) {
      atom.location = [...location];
      isChanged = true;
    }
  });
  return isChanged;
}

/**
 * Indigo lays out the R-group members of a V2000 molfile again when the file
 * has no atoms outside the R-groups, so the members lose their place and can
 * overlap. The atoms come back in the order of the file, so their coordinates
 * are taken from the file again (both have the y axis up). Nothing is changed
 * unless every member of every R-group has the same atoms as in the file.
 */
export function restoreMolfileRGroupCoordinates(
  ket: string,
  molfile: string,
): string {
  const molfileRGroups = parseRGroupMembers(molfile);
  if (!molfileRGroups || molfileRGroups.size === 0) {
    return ket;
  }

  let parsedKet: Record<string, unknown>;
  try {
    parsedKet = JSON.parse(ket);
  } catch {
    return ket;
  }

  const ketRGroups = collectKetRGroups(parsedKet);
  if (!ketRGroups || !isSameRGroups(ketRGroups, molfileRGroups)) {
    return ket;
  }

  let isChanged = false;
  molfileRGroups.forEach((molfileMembers, rgroupNumber) => {
    ketRGroups.get(rgroupNumber)?.forEach((member, index) => {
      isChanged = restoreLocations(member, molfileMembers[index]) || isChanged;
    });
  });

  return isChanged ? JSON.stringify(parsedKet) : ket;
}
