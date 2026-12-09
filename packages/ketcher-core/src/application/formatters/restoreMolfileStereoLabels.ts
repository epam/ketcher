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

import { StereoLabel } from 'domain/entities/atom';
import { Bond } from 'domain/entities/bond';

interface KetStructure {
  atoms?: Array<{ stereoLabel?: string }>;
  bonds?: Array<{ type?: number; stereo?: number; atoms?: number[] }>;
  fragments?: KetStructure[];
}

const COUNTS_LINE_V2000 = /V2000\s*$/;
const CHIRAL_FLAG_START = 12;
const CHIRAL_FLAG_END = 15;

function findChiralFlag(molfile: string): boolean | undefined {
  const countsLine = molfile
    .split(/\r\n|\r|\n/)
    .find((line) => COUNTS_LINE_V2000.test(line));
  if (countsLine === undefined) {
    return undefined;
  }
  return (
    Number.parseInt(
      countsLine.slice(CHIRAL_FLAG_START, CHIRAL_FLAG_END),
      10,
    ) === 1
  );
}

function labelStereoBondStarts(
  structure: KetStructure,
  stereoLabel: string,
): boolean {
  let isChanged = false;
  structure.bonds?.forEach((bond) => {
    if (!bond.stereo || bond.type === Bond.PATTERN.TYPE.DOUBLE) {
      return;
    }
    const atom = structure.atoms?.[bond.atoms?.[0] ?? -1];
    if (atom && !atom.stereoLabel) {
      atom.stereoLabel = stereoLabel;
      isChanged = true;
    }
  });
  structure.fragments?.forEach((fragment) => {
    isChanged = labelStereoBondStarts(fragment, stereoLabel) || isChanged;
  });
  return isChanged;
}

/**
 * Indigo gives a stereo label only to a real stereocentre. The editor labels
 * every atom that starts a wedge bond, and a label it has to add by itself is
 * always "abs". Without this, such an atom of a V2000 molfile loses the stereo
 * flag of its fragment on opening, and a file without the chiral flag turns
 * into ABS. The labels are added to the KET that Indigo returns, so the editor
 * still checks them with its own rule when the KET is read.
 */
export function restoreMolfileStereoLabels(
  ket: string,
  molfile: string,
  ignoreChiralFlag = false,
): string {
  const isChiral = findChiralFlag(molfile);
  if (isChiral === undefined) {
    return ket;
  }
  const stereoLabel =
    isChiral || ignoreChiralFlag ? StereoLabel.Abs : `${StereoLabel.And}1`;

  let parsedKet: Record<string, KetStructure | undefined>;
  try {
    parsedKet = JSON.parse(ket);
  } catch {
    return ket;
  }

  let isChanged = false;
  Object.values(parsedKet).forEach((node) => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      isChanged = labelStereoBondStarts(node, stereoLabel) || isChanged;
    }
  });

  return isChanged ? JSON.stringify(parsedKet) : ket;
}
