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

import {
  type AutomapMode,
  type CalculateMacromoleculePropertiesResult,
  type CalculateProps,
  type CalculateResult,
  type CheckResult,
  type CheckTypes,
  type ConvertResult,
  type InfoResult,
  type OutputFormatType,
  type StructService,
} from 'domain/services';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import type { StructOrString } from 'application/indigo.types';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import type { SequenceType } from 'domain/entities/monomer-chains/types';
import type { Struct } from 'domain/entities/struct';
import { defaultBondThickness } from './editor';

const defaultTypes: Array<CheckTypes> = [
  'radicals',
  'pseudoatoms',
  'stereo',
  'query',
  'overlapping_atoms',
  'overlapping_bonds',
  'rgroups',
  'chiral',
  '3d',
];
const defaultCalcProps: Array<CalculateProps> = [
  'molecular-weight',
  'most-abundant-mass',
  'monoisotopic-mass',
  'gross',
  'mass-composition',
];

type ConvertOptions = {
  outputFormat?: ChemicalMimeType;
  inputFormat?: ChemicalMimeType;
  sequenceType?: SequenceType;
  outputContentType?: ChemicalMimeType;
  monomerLibrarySavingMode?: string;
  molfileSavingSkipDate?: string;
};
type AutomapOptions = {
  mode?: AutomapMode;
};
type CheckOptions = {
  types?: Array<CheckTypes>;
};
type CalculateOptions = {
  properties?: Array<CalculateProps>;
};
type RecognizeOptions = {
  version?: string;
};
type GenerateImageOptions = {
  outputFormat?: OutputFormatType;
  backgroundColor?: string;
  bondThickness?: number;
};
export type CalculateMacromoleculePropertiesOptions = {
  // Unipositive ion concentration, mol/L.
  upc?: number;
  // Oligonucleotide concentration, mol/L.
  nac?: number;
};

function convertStructToString(
  struct: StructOrString,
  serializer: KetSerializer,
): string {
  if (typeof struct !== 'string') {
    const aidMap = new Map();
    const result = struct.clone(undefined, undefined, false, aidMap);

    return serializer.serialize(result);
  }

  return struct;
}

export class Indigo {
  readonly #structService: StructService;
  readonly #ketSerializer: KetSerializer;

  constructor(structService) {
    this.#structService = structService;
    this.#ketSerializer = new KetSerializer();
  }

  info(): Promise<InfoResult> {
    return this.#structService.info();
  }

  convert(
    struct: StructOrString,
    options?: ConvertOptions,
  ): Promise<ConvertResult> {
    const outputFormat = options?.outputFormat ?? ChemicalMimeType.KET;
    // A Struct is serialized to KET below; a string keeps the caller's format
    const inputFormat =
      options?.inputFormat ??
      (typeof struct === 'string' ? undefined : ChemicalMimeType.KET);
    const outputContentType = options?.outputContentType;

    return this.#structService.convert(
      {
        struct: convertStructToString(struct, this.#ketSerializer),
        output_format: outputFormat,
        input_format: inputFormat,
      },
      {
        'sequence-type': options?.sequenceType,
        'output-content-type': outputContentType,
        'monomer-library-saving-mode': options?.monomerLibrarySavingMode,
        'molfile-saving-skip-date': options?.molfileSavingSkipDate,
      },
    );
  }

  async layout(struct: StructOrString, options): Promise<Struct> {
    const data = await this.#structService.layout(
      {
        struct: convertStructToString(struct, this.#ketSerializer),
        output_format: ChemicalMimeType.KET,
      },
      options,
    );
    return this.#ketSerializer.deserialize(data.struct);
  }

  async clean(struct: StructOrString): Promise<Struct> {
    const data = await this.#structService.clean({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  async aromatize(struct: StructOrString): Promise<Struct> {
    const data = await this.#structService.aromatize({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  async dearomatize(struct: StructOrString): Promise<Struct> {
    const data = await this.#structService.dearomatize({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  async calculateCip(struct: StructOrString): Promise<Struct> {
    const data = await this.#structService.calculateCip({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  async automap(
    struct: StructOrString,
    options?: AutomapOptions,
  ): Promise<Struct> {
    const mode = options?.mode ?? 'discard';

    const data = await this.#structService.automap({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
      mode,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  check(struct: StructOrString, options?: CheckOptions): Promise<CheckResult> {
    const types = options?.types ?? defaultTypes;

    return this.#structService.check({
      struct: convertStructToString(struct, this.#ketSerializer),
      types,
    });
  }

  calculate(
    struct: StructOrString,
    options?: CalculateOptions,
  ): Promise<CalculateResult> {
    const properties = options?.properties ?? defaultCalcProps;

    return this.#structService.calculate({
      struct: convertStructToString(struct, this.#ketSerializer),
      properties,
    });
  }

  async recognize(image: Blob, options?: RecognizeOptions): Promise<Struct> {
    const version = options?.version ?? '';

    const data = await this.#structService.recognize(image, version);
    return this.#ketSerializer.deserialize(data.struct);
  }

  generateImageAsBase64(
    struct: StructOrString,
    options?: GenerateImageOptions,
  ): Promise<string> {
    const outputFormat = options?.outputFormat ?? 'png';
    const bondThickness = options?.bondThickness ?? defaultBondThickness;

    return this.#structService.generateImageAsBase64(
      convertStructToString(struct, this.#ketSerializer),
      {
        outputFormat,
        bondThickness,
        ...(options?.backgroundColor === undefined
          ? {}
          : { backgroundColor: options.backgroundColor }),
      },
    );
  }

  async toggleExplicitHydrogens(struct: StructOrString): Promise<Struct> {
    const data = await this.#structService.toggleExplicitHydrogens({
      struct: convertStructToString(struct, this.#ketSerializer),
      output_format: ChemicalMimeType.KET,
    });
    return this.#ketSerializer.deserialize(data.struct);
  }

  calculateMacromoleculeProperties(
    struct: string,
    options?: CalculateMacromoleculePropertiesOptions,
  ): Promise<CalculateMacromoleculePropertiesResult> {
    return this.#structService.calculateMacromoleculeProperties(
      { struct },
      options,
    );
  }
}
