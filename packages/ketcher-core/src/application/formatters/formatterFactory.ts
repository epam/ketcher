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
  type FormatterFactoryOptions,
  type StructFormatter,
  SupportedFormat,
} from './structFormatter.types';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import type { StructService, StructServiceOptions } from 'domain/services';
import type { Struct } from 'domain/entities/struct';
import { KetFormatter } from './ketFormatter';
import { ServerFormatter } from './serverFormatter';
import { MolfileHeaderRecoveryFormatter } from './molfileHeaderRecoveryFormatter';
import { isMolfileV2000LimitExceeded } from './constants';

export class FormatterFactory {
  readonly #structService: StructService;

  constructor(structService: StructService) {
    this.#structService = structService;
  }

  private separateOptions(options?: FormatterFactoryOptions): {
    shouldRecoverHeader: boolean;
    structServiceOptions: Partial<StructServiceOptions>;
  } {
    if (!options) {
      return { shouldRecoverHeader: false, structServiceOptions: {} };
    }

    const { badHeaderRecover, ignoreChiralFlag, ...structServiceOptions } =
      options;

    if (typeof ignoreChiralFlag === 'boolean') {
      structServiceOptions['ignore-no-chiral-flag'] = ignoreChiralFlag;
    }

    return {
      shouldRecoverHeader: badHeaderRecover === true,
      structServiceOptions,
    };
  }

  create(
    format: SupportedFormat,
    options?: FormatterFactoryOptions,
    struct?: Struct,
  ): StructFormatter {
    const { shouldRecoverHeader, structServiceOptions } =
      this.separateOptions(options);

    let formatter: StructFormatter;

    switch (format) {
      case SupportedFormat.ket: {
        formatter = new KetFormatter(new KetSerializer());
        break;
      }

      case SupportedFormat.mol: {
        // struct is only set when saving. Over 999 atoms/bonds V2000 can't
        // hold it, auto mode makes Indigo write V3000
        const isOversized =
          struct !== undefined && isMolfileV2000LimitExceeded(struct);
        const serverFormatter = new ServerFormatter(
          this.#structService,
          new KetSerializer(),
          isOversized ? SupportedFormat.molAuto : format,
          structServiceOptions,
        );
        formatter = shouldRecoverHeader
          ? new MolfileHeaderRecoveryFormatter(serverFormatter)
          : serverFormatter;
        break;
      }

      case SupportedFormat.cml:
      case SupportedFormat.inChIAuxInfo:
      case SupportedFormat.inChI:
      case SupportedFormat.inChIKey:
      case SupportedFormat.molV3000:
      case SupportedFormat.smiles:
      case SupportedFormat.rxnV3000:
      case SupportedFormat.smilesExt:
      case SupportedFormat.smarts:
      case SupportedFormat.cdxml:
      case SupportedFormat.cdx:
      case SupportedFormat.binaryCdx:
      case SupportedFormat.unknown:
      case SupportedFormat.rxn:
      default: {
        formatter = new ServerFormatter(
          this.#structService,
          new KetSerializer(),
          format,
          structServiceOptions,
        );
      }
    }

    return formatter;
  }
}
