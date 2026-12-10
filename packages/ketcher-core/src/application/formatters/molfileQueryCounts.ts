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

type CountName = 'ringBondCount' | 'substitutionCount';

interface KetAtom {
  location?: number[];
  ringBondCount?: number;
  substitutionCount?: number;
}

type ParsedKet = Record<
  string,
  { atoms?: KetAtom[]; nodes?: Array<{ $ref?: string }> } | undefined
>;

interface CountLine {
  index: number;
  name: CountName;
  // Pairs of an atom number (from 1) and a value.
  entries: Array<[number, number]>;
}

const COUNTS_LINE_INDEX = 3;
const COUNTS_LINE_V2000 = /V2000\s*$/;
const COUNT_LINE = /^M {2}(RBC|SUB)/;
const ENTRIES_START = 9;
const MAX_COUNT = 9;
const COORDINATE_WIDTH = 10;
// A molfile has four decimals, Indigo returns 32-bit numbers.
const POSITION_TOLERANCE = 0.001;
// The V2000 format ends at "4 or more" ring bonds and "6 or more"
// substituents. The editor has values up to 9.
const FORMAT_LIMIT: Record<CountName, number> = {
  ringBondCount: 4,
  substitutionCount: 6,
};

function splitLines(molfile: string): string[] {
  return molfile.split(/\r\n|\r|\n/);
}

function readAtomCount(lines: string[]): number | undefined {
  const countsLine = lines.at(COUNTS_LINE_INDEX);
  if (countsLine === undefined || !COUNTS_LINE_V2000.test(countsLine)) {
    return undefined;
  }
  const atomCount = Number.parseInt(countsLine.slice(0, 3), 10);
  return Number.isNaN(atomCount) ? undefined : atomCount;
}

function readCountLine(line: string, index: number): CountLine | undefined {
  const match = COUNT_LINE.exec(line);
  if (!match) {
    return undefined;
  }
  const numbers = line
    .slice(ENTRIES_START)
    .trim()
    .split(/\s+/)
    .map((value) => Number.parseInt(value, 10));
  const entries: Array<[number, number]> = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    entries.push([numbers[i], numbers[i + 1]]);
  }
  return {
    index,
    name: match[1] === 'RBC' ? 'ringBondCount' : 'substitutionCount',
    entries,
  };
}

function readCountLines(lines: string[]): CountLine[] {
  const countLines: CountLine[] = [];
  for (let index = COUNTS_LINE_INDEX + 1; index < lines.length; index++) {
    const line = lines[index];
    if (line.startsWith('M  END')) {
      break;
    }
    const countLine = readCountLine(line, index);
    if (countLine) {
      countLines.push(countLine);
    }
  }
  return countLines;
}

function collectAtoms(parsedKet: ParsedKet): KetAtom[] {
  const atoms: KetAtom[] = [];
  parsedKet.root?.nodes?.forEach((node) => {
    const structure = node.$ref ? parsedKet[node.$ref] : undefined;
    if (Array.isArray(structure?.atoms)) {
      atoms.push(...structure.atoms);
    }
  });
  return atoms;
}

// Indigo splits a structure into its fragments, so the atoms of a KET are not
// always in the order of the molfile. An atom is found by its position. When
// no atom or several atoms are at the position, none is returned.
function createAtomFinder(
  lines: string[],
  atomCount: number,
  atoms: KetAtom[],
): (atomNumber: number) => KetAtom | undefined {
  return (atomNumber) => {
    if (atomNumber < 1 || atomNumber > atomCount) {
      return undefined;
    }
    const line = lines[COUNTS_LINE_INDEX + atomNumber] ?? '';
    const position = [0, 1, 2].map((axis) =>
      Number.parseFloat(
        line.slice(axis * COORDINATE_WIDTH, (axis + 1) * COORDINATE_WIDTH),
      ),
    );
    const found = atoms.filter((atom) =>
      position.every(
        (coordinate, axis) =>
          Math.abs(coordinate - (atom.location?.[axis] ?? 0)) <
          POSITION_TOLERANCE,
      ),
    );
    return found.length === 1 ? found[0] : undefined;
  };
}

function isAboveFormatLimit(name: CountName, value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > FORMAT_LIMIT[name] &&
    value <= MAX_COUNT
  );
}

function padNumber(value: number): string {
  return String(value).padStart(3);
}

/**
 * Indigo reads a ring bond count above 4 from a V2000 molfile as no count, and
 * a substitution count of 6 and above as 0. The editor keeps these values up
 * to 9 and writes them, so they are taken from the "M  RBC" and "M  SUB" lines
 * of the file and set in the KET that Indigo returns.
 */
export function restoreMolfileQueryCounts(
  ket: string,
  molfile: string,
): string {
  const lines = splitLines(molfile);
  const atomCount = readAtomCount(lines);
  if (atomCount === undefined) {
    return ket;
  }
  const countLines = readCountLines(lines);
  if (countLines.length === 0) {
    return ket;
  }

  let parsedKet: ParsedKet;
  try {
    parsedKet = JSON.parse(ket);
  } catch {
    return ket;
  }
  const findAtom = createAtomFinder(lines, atomCount, collectAtoms(parsedKet));

  let isChanged = false;
  countLines.forEach(({ name, entries }) => {
    entries.forEach(([atomNumber, value]) => {
      const atom = findAtom(atomNumber);
      const isLimitRead =
        name === 'substitutionCount' && value === FORMAT_LIMIT[name];
      // A value that Indigo has read is kept.
      if (
        !atom ||
        atom[name] ||
        !(isLimitRead || isAboveFormatLimit(name, value))
      ) {
        return;
      }
      atom[name] = value;
      isChanged = true;
    });
  });

  return isChanged ? JSON.stringify(parsedKet) : ket;
}

/**
 * Indigo writes a ring bond count above 4 to a V2000 molfile as 4, and a
 * substitution count above 6 as 6. The values of the saved KET are put back
 * into the "M  RBC" and "M  SUB" lines, so a file that is saved and opened
 * again has the same query features.
 */
export function keepMolfileQueryCounts(molfile: string, ket: string): string {
  const lines = molfile.split('\n');
  const atomCount = readAtomCount(lines);
  if (atomCount === undefined) {
    return molfile;
  }
  const countLines = readCountLines(lines);
  if (countLines.length === 0) {
    return molfile;
  }

  let atoms: KetAtom[];
  try {
    atoms = collectAtoms(JSON.parse(ket));
  } catch {
    return molfile;
  }
  const findAtom = createAtomFinder(lines, atomCount, atoms);

  let isChanged = false;
  countLines.forEach(({ index, name, entries }) => {
    let isLineChanged = false;
    const savedEntries = entries.map(([atomNumber, value]) => {
      const source = findAtom(atomNumber)?.[name];
      if (value !== FORMAT_LIMIT[name] || !isAboveFormatLimit(name, source)) {
        return [atomNumber, value];
      }
      isLineChanged = true;
      return [atomNumber, source];
    });
    if (!isLineChanged) {
      return;
    }
    lines[index] =
      lines[index].slice(0, ENTRIES_START) +
      savedEntries
        .map(
          ([atomNumber, value]) =>
            ` ${padNumber(atomNumber)} ${padNumber(value)}`,
        )
        .join('');
    isChanged = true;
  });

  return isChanged ? lines.join('\n') : molfile;
}
