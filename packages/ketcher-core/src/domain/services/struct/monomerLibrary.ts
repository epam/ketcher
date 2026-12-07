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

import { ChemicalMimeType, type ConvertData } from './structService.types';

// Formats Indigo writes from KET without the monomer library. Any other
// output format keeps it.
const SMALL_MOLECULE_OUTPUT_FORMATS = new Set<string>([
  ChemicalMimeType.Mol,
  ChemicalMimeType.Rxn,
  ChemicalMimeType.DaylightSmiles,
  ChemicalMimeType.ExtendedSmiles,
  ChemicalMimeType.DaylightSmarts,
  ChemicalMimeType.InChI,
  ChemicalMimeType.InChIAuxInfo,
  ChemicalMimeType.InChIKey,
  ChemicalMimeType.CDX,
  ChemicalMimeType.CDXML,
  ChemicalMimeType.CML,
  ChemicalMimeType.KET,
  ChemicalMimeType.SDF,
  ChemicalMimeType.RDF,
]);

// A full JSON.parse would cost more than this check saves
const isKetInput = ({ struct, input_format: inputFormat }: ConvertData) =>
  inputFormat && inputFormat !== ChemicalMimeType.UNKNOWN
    ? inputFormat === ChemicalMimeType.KET
    : struct.trimStart().startsWith('{');

/**
 * Tells whether a convert call has to send the monomer library to Indigo.
 * Indigo parses the library on every call. KET carries its own monomer
 * templates, so writing KET to a small molecule format works without it.
 * Every read keeps it: a molfile, sequence or FASTA with monomers is matched
 * against the library.
 *
 * @internal Shared by the standalone and remote struct services.
 */
export function isMonomerLibraryNeeded(data: ConvertData): boolean {
  return !(
    isKetInput(data) && SMALL_MOLECULE_OUTPUT_FORMATS.has(data.output_format)
  );
}
