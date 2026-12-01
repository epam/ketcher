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

import type { Struct } from 'domain/entities/struct';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import type { StructFormatter } from './structFormatter.types';

const LINE_BREAK = /\r\n|[\n\r]/;

// A pasted molfile often has an extra empty line on top or lost its first
// line. Retry without the first line, then with an empty one added, and
// report the original error if both fail.
export class MolfileHeaderRecoveryFormatter implements StructFormatter {
  readonly #formatter: StructFormatter;

  constructor(formatter: StructFormatter) {
    this.#formatter = formatter;
  }

  getStringFromStructureAsync(
    struct: Struct,
    drawingEntitiesManager?: DrawingEntitiesManager,
  ): Promise<string> {
    return this.#formatter.getStringFromStructureAsync(
      struct,
      drawingEntitiesManager,
    );
  }

  async getStructureFromStringAsync(
    stringifiedStruct: string,
  ): Promise<Struct> {
    try {
      return await this.#formatter.getStructureFromStringAsync(
        stringifiedStruct,
      );
    } catch (error: unknown) {
      const lines = stringifiedStruct.split(LINE_BREAK);
      const candidates = [lines.slice(1), ['', ...lines]];

      for (const candidate of candidates) {
        try {
          return await this.#formatter.getStructureFromStringAsync(
            candidate.join('\n'),
          );
        } catch {
          // try the next one
        }
      }

      throw error;
    }
  }
}
