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

import type {
  ConvertData,
  ConvertResult,
  LayoutData,
  LayoutResult,
  StructService,
  StructServiceOptions,
} from 'domain/services';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import { type StructFormatter, SupportedFormat } from './structFormatter.types';

import type { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import type { Struct } from 'domain/entities/struct';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { getPropertiesByFormat } from './formatProperties';
import { KetcherLogger } from 'utilities';
import { SmilesFormatter } from './smilesFormatter';
import {
  keepMolfileQueryCounts,
  restoreMolfileQueryCounts,
} from './molfileQueryCounts';
import { resetMolfileStereoFlagPositions } from './resetMolfileStereoFlagPositions';
import { restoreMolfileAtoms } from './restoreMolfileAtoms';
import { restoreMolfileCoordinates } from './restoreMolfileCoordinates';
import { restoreMolfileDataSGroupPositions } from './restoreMolfileDataSGroupPositions';
import { restoreMolfileRGroupCoordinates } from './restoreMolfileRGroupCoordinates';
import { restoreMolfileStereoLabels } from './restoreMolfileStereoLabels';

type ConvertPromise = (
  data: ConvertData,
  options?: StructServiceOptions,
) => Promise<ConvertResult>;

type LayoutPromise = (
  data: LayoutData,
  options?: StructServiceOptions,
) => Promise<LayoutResult>;

export class ServerFormatter implements StructFormatter {
  readonly #structService: StructService;
  readonly #ketSerializer: KetSerializer;
  readonly #format: SupportedFormat;
  readonly #options?: StructServiceOptions;

  constructor(
    structService: StructService,
    ketSerializer: KetSerializer,
    format: SupportedFormat,
    options?: StructServiceOptions,
  ) {
    this.#structService = structService;
    this.#ketSerializer = ketSerializer;
    this.#format = format;
    this.#options = options;
  }

  async getStringFromStructureAsync(
    struct: Struct,
    drawingEntitiesManager?: DrawingEntitiesManager,
  ): Promise<string> {
    const formatProperties = getPropertiesByFormat(this.#format);

    try {
      const stringifiedStruct = this.#ketSerializer.serialize(
        struct,
        drawingEntitiesManager,
      );
      const convertResult = await this.#structService.convert(
        {
          struct: stringifiedStruct,
          input_format: ChemicalMimeType.KET,
          output_format: formatProperties.mime,
        },
        { ...this.#options, ...formatProperties.options },
      );

      return this.#format === SupportedFormat.mol
        ? keepMolfileQueryCounts(convertResult.struct, stringifiedStruct)
        : convertResult.struct;
    } catch (error: unknown) {
      let message;
      if (
        error instanceof Error &&
        error.message === 'Server is not compatible'
      ) {
        message = `${formatProperties.name} is not supported.`;
      } else {
        const details = error instanceof Error ? error.message : String(error);
        message = `Convert error!\n${details}`;
      }
      KetcherLogger.error(
        'serverFormatter.ts::getStringFromStructureAsync',
        error,
      );
      throw new Error(message, { cause: error });
    }
  }

  getCallingMethod(
    stringifiedStruct: string,
    format: SupportedFormat,
  ): {
    method: LayoutPromise | ConvertPromise;
    struct: string;
  } {
    if (this.#format === SupportedFormat.smiles) {
      return {
        method: SmilesFormatter.isContainsCoordinates(stringifiedStruct)
          ? this.#structService.convert
          : this.#structService.layout,
        // SMILES is a single-line format, so surrounding whitespace is never
        // meaningful. Indigo re-detects the format from the content and treats
        // trailing newlines (e.g. left over by a copy-paste) as a multi-line
        // molfile/rxnfile, so it must be trimmed as the layout branch below does.
        struct: stringifiedStruct.trim(),
      };
    }
    const withCoords = getPropertiesByFormat(format).supportsCoords;
    const shouldConvert = format === SupportedFormat.idt || withCoords;
    if (shouldConvert) {
      return {
        method: this.#structService.convert,
        struct: stringifiedStruct,
      };
    }
    return {
      method: this.#structService.layout,
      struct: stringifiedStruct.trim(),
    };
  }

  // What Indigo changes or leaves out when it reads a V2000 molfile is taken
  // back from the text of the file, so the structure opens as it was saved.
  #restoreMolfileKet(ket: string, molfile: string): string {
    const steps = [
      (value: string) => restoreMolfileCoordinates(value, molfile),
      (value: string) => restoreMolfileRGroupCoordinates(value, molfile),
      (value: string) =>
        restoreMolfileStereoLabels(
          value,
          molfile,
          this.#options?.['ignore-no-chiral-flag'] === true,
        ),
      (value: string) => restoreMolfileAtoms(value, molfile),
      (value: string) => restoreMolfileQueryCounts(value, molfile),
    ];
    return steps.reduce((value, step) => step(value), ket);
  }

  async getStructureFromStringAsync(
    stringifiedStruct: string,
  ): Promise<Struct> {
    const { method, struct } = this.getCallingMethod(
      stringifiedStruct,
      this.#format,
    );
    const data: ConvertData | LayoutData = {
      struct,
      output_format: getPropertiesByFormat(SupportedFormat.ket).mime,
    };

    try {
      const result = await method(data, this.#options);
      const isMolfile = this.#format === SupportedFormat.mol;
      const ket = isMolfile
        ? this.#restoreMolfileKet(result.struct, stringifiedStruct)
        : result.struct;
      const parsedStruct = this.#ketSerializer.deserialize(ket);
      if (isMolfile) {
        restoreMolfileDataSGroupPositions(parsedStruct, ket);
        resetMolfileStereoFlagPositions(parsedStruct);
      }
      if (method === this.#structService.layout) {
        parsedStruct.rescale();
      }
      return parsedStruct;
    } catch (error: unknown) {
      if (
        !(error instanceof Error) ||
        error.message !== 'Server is not compatible'
      ) {
        KetcherLogger.error(
          'serverFormatter.ts::getStructureFromStringAsync',
          error,
        );
        const details = error instanceof Error ? error.message : String(error);
        throw new Error(`Convert error!\n${details}`, { cause: error });
      }

      const formatError =
        this.#format === 'smiles'
          ? `${
              getPropertiesByFormat(SupportedFormat.smilesExt).name
            } and opening of ${
              getPropertiesByFormat(SupportedFormat.smiles).name
            }`
          : getPropertiesByFormat(this.#format).name;

      throw new Error(`${formatError} is not supported in standalone mode.`, {
        cause: error,
      });
    }
  }
}
