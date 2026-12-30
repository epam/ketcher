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
  AromatizeCommandData,
  AutomapCommandData,
  CalculateCipCommandData,
  CalculateCommandData,
  CheckCommandData,
  CleanCommandData,
  Command,
  CommandData,
  CommandOptions,
  ConvertCommandData,
  DearomatizeCommandData,
  GenerateImageCommandData,
  GenerateInchIKeyCommandData,
  IndigoModule,
  IndigoOptions,
  InputMessage,
  LayoutCommandData,
  OutputMessage,
  ExplicitHydrogensCommandData,
  CalculateMacromoleculePropertiesCommandData,
} from './indigoWorker.types';

import indigoModuleFn from '_indigo-ketcher-import-alias_';

const normalizeError = (error: unknown): Error => {
  if (error instanceof Error) return error;
  if (typeof error === 'string') return new Error(error);

  try {
    return new Error(JSON.stringify(error));
  } catch {
    return new Error(String(error));
  }
};

type HandlerType = (
  indigo: IndigoModule,
  indigoOptions: IndigoOptions,
) => string;

const indigoModulePromise = indigoModuleFn();

function handle(
  handler: HandlerType,
  options?: CommandOptions,
  messageType?: Command,
  inputData?: string,
  requestId?: number,
) {
  void (async () => {
    const indigo = await indigoModulePromise;
    const indigoOptions = new indigo.MapStringString();
    let msg: OutputMessage<string>;
    try {
      setOptions(indigoOptions, options ?? {});
      const payload = handler(indigo, indigoOptions);
      msg = {
        type: messageType,
        payload,
        hasError: false,
        inputData,
        requestId,
      };
    } catch (error) {
      const errorMessage = normalizeError(error).message;
      msg = {
        type: messageType,
        hasError: true,
        error: errorMessage,
        inputData,
        requestId,
      };
    } finally {
      indigoOptions.delete();
    }

    globalThis.postMessage(msg);
  })();
}

function setOptions(indigoOptions: IndigoOptions, options: CommandOptions) {
  for (const [key, value] of Object.entries(options)) {
    if (value == null) continue;
    indigoOptions.set(key, value.toString());
  }
}

globalThis.onmessage = (e: MessageEvent<InputMessage<CommandData>>) => {
  const message = e.data;

  switch (message.type) {
    case Command.GenerateImageAsBase64: {
      const data: GenerateImageCommandData =
        message.data as GenerateImageCommandData;
      handle(
        (indigo, indigoOptions) => indigo.render(data.struct, indigoOptions),
        {
          ...data.options,
          'render-output-format': data.outputFormat,
          ...(data.backgroundColor === undefined
            ? {}
            : { 'render-background-color': data.backgroundColor }),
        },
        Command.GenerateImageAsBase64,
        data.struct,
      );
      break;
    }

    case Command.Layout: {
      const data: LayoutCommandData = message.data as LayoutCommandData;
      handle(
        (indigo, indigoOptions) => {
          const response = indigo.layout(
            data.struct,
            data.format,
            indigoOptions,
          );
          return JSON.parse(response);
        },
        data.options,
        Command.Layout,
      );
      break;
    }

    case Command.Dearomatize: {
      const data: DearomatizeCommandData =
        message.data as DearomatizeCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.dearomatize(data.struct, data.format, indigoOptions),
        data.options,
        Command.Dearomatize,
      );
      break;
    }

    case Command.Check: {
      const data: CheckCommandData = message.data as CheckCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.check(
            data.struct,
            data.types?.length ? data.types.join(';') : '',
            indigoOptions,
          ),
        data.options,
        Command.Check,
      );
      break;
    }

    case Command.CalculateCip: {
      const data: CalculateCipCommandData =
        message.data as CalculateCipCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.calculateCip(data.struct, data.format, indigoOptions),
        data.options,
        Command.CalculateCip,
      );
      break;
    }

    case Command.Calculate: {
      const data: CalculateCommandData = message.data as CalculateCommandData;
      handle(
        (indigo, indigoOptions) => {
          const selectedAtoms = new indigo.VectorInt();
          try {
            data.selectedAtoms.forEach((atomId) =>
              selectedAtoms.push_back(atomId),
            );
            return indigo.calculate(data.struct, indigoOptions, selectedAtoms);
          } finally {
            selectedAtoms.delete();
          }
        },
        data.options,
        Command.Calculate,
      );
      break;
    }

    case Command.Automap: {
      const data: AutomapCommandData = message.data as AutomapCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.automap(data.struct, data.mode, data.format, indigoOptions),
        data.options,
        Command.Automap,
      );
      break;
    }

    case Command.Aromatize: {
      const data: AromatizeCommandData = message.data as AromatizeCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.aromatize(data.struct, data.format, indigoOptions),
        data.options,
        Command.Aromatize,
      );
      break;
    }

    case Command.Clean: {
      const data: CleanCommandData = message.data as CleanCommandData;
      handle(
        (indigo, indigoOptions) => {
          const selectedAtoms = new indigo.VectorInt();
          try {
            data.selectedAtoms.forEach((atomId) =>
              selectedAtoms.push_back(atomId),
            );
            return indigo.clean2d(
              data.struct,
              data.format,
              indigoOptions,
              selectedAtoms,
            );
          } finally {
            selectedAtoms.delete();
          }
        },
        data.options,
        Command.Clean,
      );
      break;
    }

    case Command.Convert: {
      const data: ConvertCommandData = message.data as ConvertCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.convert(data.struct, data.format, indigoOptions),
        data.options,
        Command.Convert,
        data.struct,
        message.requestId,
      );
      break;
    }

    case Command.Info: {
      handle((indigo) => indigo.version(), undefined, Command.Info);
      break;
    }

    case Command.GetInChIKey: {
      const data: GenerateInchIKeyCommandData =
        message.data as GenerateInchIKeyCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.convert(data.struct, 'inchi-key', indigoOptions),
        undefined,
        Command.GetInChIKey,
      );
      break;
    }

    case Command.ExplicitHydrogens: {
      const data: ExplicitHydrogensCommandData =
        message.data as ExplicitHydrogensCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.convert_explicit_hydrogens(
            data.struct,
            data.mode,
            data.format,
            indigoOptions,
          ),
        { 'valence-mode': data?.options?.['valence-mode'] },
        Command.ExplicitHydrogens,
      );
      break;
    }

    case Command.CalculateMacromoleculeProperties: {
      const data: CalculateMacromoleculePropertiesCommandData =
        message.data as CalculateMacromoleculePropertiesCommandData;
      handle(
        (indigo, indigoOptions) =>
          indigo.calculateMacroProperties(data.struct, indigoOptions),
        data.options,
        Command.CalculateMacromoleculeProperties,
      );
      break;
    }

    default: {
      throw new Error('Unsupported enum type');
    }
  }
};
