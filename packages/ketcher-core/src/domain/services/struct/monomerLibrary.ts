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

/**
 * Tells whether a convert call has to send the monomer library to Indigo.
 * Indigo parses the library on every call. KET carries its own monomer
 * templates, so writing KET to a small molecule format works without it.
 * The caller has to declare KET as the input format: the content is not
 * inspected, so a call without it keeps the library. Every read keeps it too:
 * a molfile, sequence or FASTA with monomers is matched against the library.
 *
 * @internal Shared by the standalone and remote struct services.
 */
export function isMonomerLibraryNeeded(data: ConvertData): boolean {
  return !(
    data.input_format === ChemicalMimeType.KET &&
    SMALL_MOLECULE_OUTPUT_FORMATS.has(data.output_format)
  );
}
